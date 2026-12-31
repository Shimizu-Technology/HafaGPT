import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RatingPanel } from './RatingPanel';

const names = ['Again I did not remember', 'Hard I remembered with help', 'Good I remembered', 'Easy I knew it right away'];

describe('RatingPanel', () => {
  it('maps the four learner choices to canonical review qualities', async () => {
    const user = userEvent.setup();
    const onRate = vi.fn();
    render(<RatingPanel turned onRate={onRate} />);
    expect(screen.getByRole('group', { name: 'How well did you remember?' })).toBeInTheDocument();
    for (const name of names) await user.click(screen.getByRole('button', { name }));
    expect(onRate.mock.calls).toEqual([[2], [3], [4], [5]]);
  });

  it('explains each choice in view once the card is turned', () => {
    const panel = render(<RatingPanel turned={false} onRate={() => undefined} />);
    const words = ['I forgot', 'With help', 'I knew it', 'Right away'];
    for (const word of words) expect(screen.getByText(word)).toHaveClass('invisible'); // Its place is there already
    panel.rerender(<RatingPanel turned onRate={() => undefined} />);
    for (const word of words) expect(screen.getByText(word)).not.toHaveClass('invisible');
  });

  it('is there before the card is turned, and does nothing yet', async () => {
    const user = userEvent.setup();
    const onRate = vi.fn();
    render(<RatingPanel turned={false} onRate={onRate} />);
    for (const name of names) { expect(screen.getByRole('button', { name })).toBeDisabled(); await user.click(screen.getByRole('button', { name })); }
    expect(onRate).not.toHaveBeenCalled();
  });

  it('takes no second rating while one is saving, and keeps the keyboard in place', async () => {
    const user = userEvent.setup();
    const onRate = vi.fn();
    render(<RatingPanel turned saving={4} onRate={onRate} />);
    for (const name of names) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await user.click(button);
      expect(button).toHaveFocus();
    }
    expect(onRate).not.toHaveBeenCalled();
  });

  it('announces a rating that was not saved', () => {
    render(<RatingPanel turned error="Not saved. Please try again." onRate={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Not saved');
  });
});
