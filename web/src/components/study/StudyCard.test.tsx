import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { StudyCard } from './StudyCard';

vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));

const card = { front: 'Håfa Adai', back: 'Hello', pronunciation: 'HAH-fah ah-DIE', example: 'A useful example' };
function Turning(props: Partial<typeof card> & { teaching?: boolean }) {
  const [flipped, setFlipped] = useState(false);
  return <StudyCard {...card} {...props} flipped={flipped} onFlip={() => setFlipped(!flipped)} />;
}

describe('StudyCard', () => {
  it('turns with the keyboard and says which side is up', async () => {
    const user = userEvent.setup();
    render(<Turning />);
    screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }).focus();
    await user.keyboard('{Enter}');
    const turned = screen.getByRole('button', { name: 'Show the Chamorro side for Hello' });
    expect(turned).toHaveAttribute('aria-pressed', 'true');
    expect(turned).toHaveFocus();
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('reads the meaning, the word, how to say it and the example from the back', async () => {
    const user = userEvent.setup();
    render(<Turning />);
    const button = screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' });
    expect(button).not.toHaveAccessibleDescription();
    await user.click(button);
    expect(button).toHaveAccessibleDescription('Hello Håfa Adai (HAH-fah ah-DIE) A useful example');
  });

  it('writes the sound on the front only where a lesson asks for it', () => {
    const { container, rerender } = render(<Turning />);
    const front = () => container.querySelector('[aria-hidden="false"]');
    expect(front()).not.toHaveTextContent('HAH-fah');
    rerender(<Turning teaching />);
    expect(front()).toHaveTextContent('HAH-fah');
    // The button has its own name, so the sound is its description
    expect(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' })).toHaveAccessibleDescription('(HAH-fah ah-DIE)');
  });

  it('shows the picture with the answer, and on the front only where a lesson teaches the word', () => {
    const art = <svg data-testid="picture" />;
    const side = () => screen.getByTestId('picture').closest('[aria-hidden]');
    const { rerender } = render(<StudyCard {...card} art={art} flipped={false} onFlip={() => undefined} />);
    expect(side()).toHaveAttribute('aria-hidden', 'true'); // On the side that is still down
    rerender(<StudyCard {...card} art={art} flipped onFlip={() => undefined} />);
    expect(side()).toHaveAttribute('aria-hidden', 'false');
    rerender(<StudyCard {...card} art={art} teaching flipped={false} onFlip={() => undefined} />);
    expect(side()).toHaveAttribute('aria-hidden', 'false');
  });

  it('keeps the sound in reach on both sides, apart from the turn', async () => {
    const user = userEvent.setup();
    render(<Turning />);
    const sound = screen.getByRole('button', { name: 'Hear it: Håfa Adai' });
    const turn = screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' });
    expect(turn.contains(sound)).toBe(false);
    await user.click(sound);
    expect(turn).toHaveAttribute('aria-pressed', 'false');
    await user.click(turn);
    expect(screen.getByRole('button', { name: 'Hear it: Håfa Adai' })).toBe(sound);
  });

  it('keeps its height when the browser bars come and go, and measures again when the phone turns', () => {
    const resize = (width: number, height: number) => act(() => { Object.assign(window, { innerWidth: width, innerHeight: height }); window.dispatchEvent(new Event('resize')); });
    const { innerWidth, innerHeight } = window;
    Object.assign(window, { innerWidth: 390, innerHeight: 660 });
    const { container } = render(<Turning />);
    const room = () => container.querySelector<HTMLElement>('[style*="--card"]')!.style.getPropertyValue('--card');
    expect(room()).toBe('310px');
    resize(390, 745);
    expect(room()).toBe('310px');
    resize(745, 390);
    expect(room()).toBe('183px');
    resize(innerWidth, innerHeight);
  });
});
