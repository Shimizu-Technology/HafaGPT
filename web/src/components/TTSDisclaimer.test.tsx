import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TTSDisclaimer } from './TTSDisclaimer';

afterEach(() => vi.restoreAllMocks());

/** Open the note from a button at this place on a screen of this size, and read where it is drawn. */
function openAt([left, top]: [number, number], [width, height]: [number, number]) {
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(height);
  vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue({ left, top, width: 44, height: 44, right: left + 44, bottom: top + 44, x: left, y: top, toJSON: () => null });
  render(<TTSDisclaimer />);
  fireEvent.click(screen.getByRole('button', { name: 'About the voice' }));
  const { style } = screen.getByRole('note');
  const px = (value: string) => parseFloat(value);
  const box = { left: left + px(style.left), width: px(style.width), tall: px(style.maxHeight) };
  return { ...box, right: box.left + box.width, from: style.top ? top + px(style.top) : top + 44 - px(style.bottom) - box.tall };
}

describe('the note about the voice', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['a phone', [280, 8], [390, 844]], ['a small phone', [210, 8], [320, 568]], ['a phone on its side', [740, 8], [844, 390]], ['a computer', [1000, 64], [1280, 800]], ['low on the page', [20, 500], [390, 600]],
  ])('opens whole on %s', (_name, button, screenSize) => {
    const box = openAt(button, screenSize);
    expect(box.left).toBeGreaterThanOrEqual(8);
    expect(box.right).toBeLessThanOrEqual(screenSize[0] - 8);
    expect(box.from).toBeGreaterThanOrEqual(8);
    expect(box.from + box.tall).toBeLessThanOrEqual(screenSize[1] - 8);
    expect(box.tall).toBeGreaterThan(200);
  });

  it('closes with Escape, with a tap outside and with its own button', () => {
    render(<><TTSDisclaimer /><p>Elsewhere</p></>);
    const button = screen.getByRole('button', { name: 'About the voice' });
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole('note'));
    expect(screen.getByRole('note')).toHaveTextContent('The voice is made by AI. No fluent speaker has checked it yet.');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
