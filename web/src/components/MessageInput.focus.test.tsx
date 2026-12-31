import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MessageInput } from './MessageInput';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const show = () => render(<><button type="button">Toggle theme</button><MessageInput onSend={() => false} /></>);

it('puts a mouse user in the message box when the tutor opens', () => {
  show();
  act(() => { vi.advanceTimersByTime(150); });
  expect(screen.getByRole('textbox')).toHaveFocus();
});

it('does not pull someone off a control they reached while it was opening', () => {
  show();
  const theme = screen.getByRole('button', { name: 'Toggle theme' });
  theme.focus();
  act(() => { vi.advanceTimersByTime(150); });
  expect(theme).toHaveFocus();
});
