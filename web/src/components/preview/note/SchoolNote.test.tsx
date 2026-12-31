import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import canonical from '../../../../../api/language_content/canonical_vocabulary.json';
import manifest from '../../../../public/audio_manifest.json';
import { routeHasAppBar } from '../../../lib/routes';
import { EXTRA_ITEMS, NOTE_WORDS } from './noteContent';
import { forgetTold } from '../DayChrome';
import { DayPreview } from '../DayPreview';

const speak = vi.fn(async () => {});
vi.mock('../../../hooks/useSpeech', () => ({
  useSpeech: () => ({ speak, stop: vi.fn(), isSpeaking: false, isPreloading: false, playbackSource: null, speechError: null }),
}));
vi.mock('../../../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('@clerk/clerk-react', () => ({ SignInButton: () => null }));

const open = (path = '/preview/day/school') => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route path="/preview/day/:momentId?/:step?" element={<DayPreview />} /></Routes></MemoryRouter>,
);
const wordButton = (chamorro: string) => screen.getByRole('button', { name: new RegExp(`^${chamorro}[,.] ?.*Hear it`) });
const thing = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  speak.mockClear();
  forgetTold();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
});

describe('the note from school: language', () => {
  it.each([...NOTE_WORDS, ...EXTRA_ITEMS])('copies $chamorro exactly from a sourced entry that has a recording', word => {
    const entry = canonical.entries.find(item => item.id === word.entryId);
    expect(entry?.recommended_teaching_term).toBe(word.chamorro);
    expect(entry?.canonical_chamorro).toBe(word.chamorro);
    expect(['verified', 'source_backed']).toContain(entry?.review_status);
    expect(entry?.english.toLowerCase().replace(/[()]/g, '')).toContain(word.english);
    // A missing key would make the button request new speech.
    expect(Object.keys(manifest.words)).toContain(word.soundKey);
    expect(word.soundKey.replace(/!$/, '')).toBe(word.chamorro);
  });
});

describe('the note from school: journey', () => {
  it('goes from an unread note to a packed bag and back to a fresh note', () => {
    open();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Can you read the whole note?');
    expect(screen.getByText(/No fluent speaker has checked these words yet/)).toBeInTheDocument();
    expect(screen.getByText(/The note is made up/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pack the bag/ })).toBeNull();

    NOTE_WORDS.forEach(word => {
      fireEvent.click(wordButton(word.chamorro));
      expect(speak).toHaveBeenLastCalledWith(word.soundKey);
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Now you can read the whole note.');

    fireEvent.click(screen.getByRole('link', { name: /Pack the bag/ }));
    fireEvent.click(thing('A fish'));
    expect(screen.getByText(/The note didn't ask for it/)).toHaveTextContent('That is Guihan, fish.');
    for (const name of ['Leafy greens and a carrot', 'A bottle of water', 'A red shirt', 'A pot of rice']) fireEvent.click(thing(name));

    fireEvent.click(screen.getByRole('link', { name: /See your six words/ }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ready for Friday');
    fireEvent.click(screen.getByRole('link', { name: /Read the note again/ }));
    expect(screen.getByText('0 of 6 words open')).toBeInTheDocument();
  });

  it('keeps opened words when coming back from packing', () => {
    open();
    NOTE_WORDS.forEach(word => fireEvent.click(wordButton(word.chamorro)));
    fireEvent.click(screen.getByRole('link', { name: /Pack the bag/ }));
    fireEvent.click(screen.getByRole('link', { name: 'The note' }));
    expect(screen.getByRole('link', { name: /Pack the bag/ })).toBeInTheDocument();
  });

  it('goes on to dinner, or back to the day', () => {
    open('/preview/day/school/ready');
    expect(screen.getByRole('link', { name: 'See the whole day' })).toHaveAttribute('href', '/preview/day');
    fireEvent.click(screen.getByRole('link', { name: /Next: dinner outside/ }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Månnge'");
  });

  it('asks the reader for nothing, and has no app bar over it', () => {
    const { container } = open();
    expect(container.querySelector('input, textarea, select')).toBeNull();
    expect(routeHasAppBar('/preview/day/school/play')).toBe(false);
  });
});
