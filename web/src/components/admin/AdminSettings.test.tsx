import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSettings } from './AdminSettings';

const adminSettingsMocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  data: {
    settings: {
      promo_enabled: { value: 'true' },
      promo_end_date: { value: '2026-12-31' },
      promo_title: { value: 'Unlimited learning' },
      theme: { value: 'christmas' },
      theme_enabled: { value: 'false' },
      theme_end_date: { value: '2026-01-06' },
    },
  },
}));

vi.mock('../../hooks/useAdminQuery', () => ({
  useAdminSettings: () => ({
    data: adminSettingsMocks.data,
    isLoading: false,
    error: null,
  }),
  useUpdateAdminSettings: () => ({
    mutateAsync: adminSettingsMocks.mutateAsync,
    isPending: false,
  }),
}));

vi.mock('./AdminLayout', () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('AdminSettings seasonal theme controls', () => {
  beforeEach(() => {
    adminSettingsMocks.mutateAsync.mockReset();
    adminSettingsMocks.mutateAsync.mockResolvedValue({ success: true });
  });

  it('saves seasonal visuals independently from promotional access', async () => {
    const user = userEvent.setup();
    render(<AdminSettings />);

    const seasonalToggle = screen.getByRole('switch', { name: 'Enable seasonal effects' });
    expect(seasonalToggle).toHaveAttribute('aria-checked', 'false');

    await user.click(seasonalToggle);
    await user.clear(screen.getByLabelText('Seasonal theme end date'));
    expect(screen.getByRole('alert')).toHaveTextContent(/choose an end date/i);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    await user.type(screen.getByLabelText('Seasonal theme end date'), '2099-01-06');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(adminSettingsMocks.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          promo_enabled: 'true',
          theme: 'christmas',
          theme_enabled: 'true',
          theme_end_date: '2099-01-06',
        }),
      );
    });
  });

  it('says so on the page when a save fails, and keeps what was typed', async () => {
    adminSettingsMocks.mutateAsync.mockRejectedValue(new Error('We couldn’t confirm whether this was saved. Reload this page to check.'));
    const user = userEvent.setup();
    render(<AdminSettings />);
    await user.click(screen.getByRole('switch', { name: 'Enable seasonal effects' }));
    await user.clear(screen.getByLabelText('Seasonal theme end date'));
    await user.type(screen.getByLabelText('Seasonal theme end date'), '2099-01-06');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t confirm whether this was saved. Reload this page to check.');
    expect(screen.queryByText('Settings saved successfully!')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Seasonal theme end date')).toHaveValue('2099-01-06');
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends a double press once, and an earlier success goes away when the next save starts', async () => {
    const user = userEvent.setup();
    render(<AdminSettings />);
    const change = () => user.type(screen.getByLabelText('Banner Title'), '!');
    await change();
    const save = screen.getByRole('button', { name: 'Save changes' });
    act(() => { save.click(); save.click(); });
    expect(await screen.findByText('Settings saved successfully!')).toBeInTheDocument();
    expect(adminSettingsMocks.mutateAsync).toHaveBeenCalledTimes(1);

    adminSettingsMocks.mutateAsync.mockRejectedValue(new Error('Not saved'));
    await change();
    await user.click(screen.getByRole('button', { name: /Save/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved');
    expect(screen.queryByText('Settings saved successfully!')).not.toBeInTheDocument();
    expect(adminSettingsMocks.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
