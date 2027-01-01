import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Toast } from './Toast';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it.each([[false, 2500], [true, 8000]])('failed %s: one of our icons, and it goes after %i ms', (failed, ms) => {
  const onClose = vi.fn();
  render(<Toast message="Stopped sharing" description="The link no longer works." failed={failed} onClose={onClose} />);
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent(/^Stopped sharingThe link no longer works\.$/);
  expect(notice.querySelectorAll('svg')).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(ms - 1); });
  expect(onClose).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1); });
  expect(onClose).toHaveBeenCalledOnce();
});
