import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { scopeSettingsDrafts } from '../hooks/useSettingsDraft';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from './SettingsPage';

const settingsMocks = vi.hoisted(() => ({
  updatePreferencesAsync: vi.fn(),
  updateDailyGoal: vi.fn(),
  xpData: null as null | {
    total_xp: number;
    level: number;
    xp_progress: number;
    daily_goal_minutes: number;
  },
  xpError: false,
  accountKey: 'settings-test',
  completed: true,
  reminder: false,
  dismissReminder: vi.fn(),
  setTheme: vi.fn(),
  plan: {} as { isPremium?: boolean; premiumUnknown?: boolean; isLoading?: boolean },
  openUserProfile: vi.fn(),
}));

vi.mock('@clerk/clerk-react', () => ({ useClerk: () => ({ openUserProfile: settingsMocks.openUserProfile }) }));

vi.mock('../hooks/useUserPreferences', () => ({
  useUserPreferences: () => ({
    accountKey: settingsMocks.accountKey,
    preferences: {
      skill_level: 'beginner',
      learning_goal: 'all',
      learner_mode: 'self',
      reading_support: 'short_text_audio',
      onboarding_completed: settingsMocks.completed,
    },
    showOnboardingReminder: settingsMocks.reminder,
    dismissOnboardingReminder: settingsMocks.dismissReminder,
    updatePreferencesAsync: settingsMocks.updatePreferencesAsync,
    isUpdating: false,
  }),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', preference: 'system', setTheme: settingsMocks.setTheme }),
}));

vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ isChristmasTheme: false, isNewYearTheme: false, ...settingsMocks.plan }),
}));

vi.mock('../hooks/useXP', () => ({
  useXP: () => ({ data: settingsMocks.xpData, isLoading: false, isError: settingsMocks.xpError }),
  useUpdateDailyGoal: () => ({ mutateAsync: settingsMocks.updateDailyGoal, isPending: false }),
  getLevelInfo: () => ({ emoji: '', title: '' }),
}));

vi.mock('./AuthButton', () => ({ AuthButton: () => null }));

/** The line of a setting, with what is chosen. */
const row = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) });
const choose = (label: string, option: RegExp) => {
  fireEvent.click(row(label));
  fireEvent.click(within(screen.getByRole('group', { name: label })).getByRole('button', { name: option }));
};

describe('learning preference settings', () => {
  it('offers System, Light and Dark as immediate appearance choices', () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(settingsMocks.setTheme).toHaveBeenCalledWith('dark');
  });
  beforeEach(() => {
    Object.assign(settingsMocks, { accountKey: 'settings-test', completed: true, reminder: false });
    scopeSettingsDrafts(undefined);
    scopeSettingsDrafts('settings-test');
    settingsMocks.updatePreferencesAsync.mockReset();
    settingsMocks.updatePreferencesAsync.mockResolvedValue(undefined);
    settingsMocks.updateDailyGoal.mockReset();
    settingsMocks.updateDailyGoal.mockResolvedValue({ daily_goal_minutes: 15 });
    settingsMocks.xpData = {
      total_xp: 0,
      level: 1,
      xp_progress: 0,
      daily_goal_minutes: 10,
    };
    settingsMocks.xpError = false;
  });

  it('says which plan a member has, and how to change or cancel one', () => {
    settingsMocks.plan = {};
    const free = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByRole('region', { name: 'Your plan' })).toHaveTextContent('Free8 AI chat messages, 10 learning games and 5 quizzes per day.');
    expect(screen.getByRole('link', { name: 'See Premium and prices' })).toHaveAttribute('href', '/pricing');
    expect(screen.queryByRole('button', { name: 'Manage Subscription' })).toBeNull();
    free.unmount();

    settingsMocks.plan = { isPremium: true };
    const paid = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Manage Subscription' }));
    expect(settingsMocks.openUserProfile).toHaveBeenCalledTimes(1);
    paid.unmount();

    // Neither Free nor Premium is claimed when it can't be told.
    settingsMocks.plan = { premiumUnknown: true };
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByRole('region', { name: 'Your plan' })).toHaveTextContent('We can’t check your plan right now');
    expect(screen.getByRole('button', { name: 'Manage Subscription' })).toBeInTheDocument();
    settingsMocks.plan = {};
  });

  it('keeps every capability preference editable and saves the allowlisted values', async () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    choose('How you are learning', /learning with a child/i);
    choose('Reading support', /audio and pictures first/i);
    choose('Chamorro confidence', /comfortable with chamorro/i);
    choose('Primary goal', /culture and heritage/i);
    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(settingsMocks.updatePreferencesAsync).toHaveBeenCalledWith({
      skill_level: 'advanced',
      learning_goal: 'culture',
      learner_mode: 'with_child',
      reading_support: 'audio_pictures',
    }));
    expect(settingsMocks.updateDailyGoal).toHaveBeenCalledWith(15);
  });

  it('does not save a divergent preference when the tracked goal cannot update', async () => {
    settingsMocks.updateDailyGoal.mockRejectedValueOnce(new Error('offline'));
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not save/i);
    expect(settingsMocks.updatePreferencesAsync).not.toHaveBeenCalled();
  });

  it('restores the previous daily goal when a combined metadata save fails', async () => {
    settingsMocks.updatePreferencesAsync.mockRejectedValueOnce(new Error('clerk offline'));
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    choose('How you are learning', /learning with a child/i);
    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/restored your previous daily session/i);
    expect(settingsMocks.updateDailyGoal.mock.calls).toEqual([[15], [10]]);
  });

  it('reports a possible partial save when compensating the daily goal also fails', async () => {
    settingsMocks.updatePreferencesAsync.mockRejectedValueOnce(new Error('clerk offline'));
    settingsMocks.updateDailyGoal
      .mockResolvedValueOnce({ daily_goal_minutes: 15 })
      .mockRejectedValueOnce(new Error('rollback offline'));
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    choose('How you are learning', /learning with a child/i);
    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/daily session may have changed/i);
    expect(settingsMocks.updateDailyGoal.mock.calls).toEqual([[15], [10]]);
  });

  it('never writes a guessed daily goal when the saved goal could not load', async () => {
    settingsMocks.xpData = null;
    settingsMocks.xpError = true;
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    expect(row('Preferred daily session')).toBeDisabled();
    expect(row('Preferred daily session')).toHaveAccessibleName('Preferred daily session Not loaded'); // And not a guess
    expect(screen.getByRole('alert')).toHaveTextContent(/will not be changed/i);

    choose('How you are learning', /learning with a child/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(settingsMocks.updatePreferencesAsync).toHaveBeenCalled());
    expect(settingsMocks.updateDailyGoal).not.toHaveBeenCalled();
  });

  it('saves a session-only change without a second provider write', async () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(settingsMocks.updateDailyGoal).toHaveBeenCalledWith(15));
    expect(settingsMocks.updatePreferencesAsync).not.toHaveBeenCalled();
  });

  it('shows and preserves an explicitly disabled time goal', () => {
    settingsMocks.xpData = {
      total_xp: 0,
      level: 1,
      xp_progress: 0,
      daily_goal_minutes: 0,
    };

    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    expect(row('Preferred daily session')).toHaveAccessibleName(/no time goal/i);
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });
  it('keeps edited choices across in-app departure and remount, then discards only the draft', () => {
    render(<MemoryRouter initialEntries={['/settings']}><Routes>
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/support" element={<Link to="/settings">Return to settings</Link>} />
    </Routes></MemoryRouter>);
    choose('How you are learning', /helping family/i);
    fireEvent.click(screen.getByRole('link', { name: /help & support/i }));
    fireEvent.click(screen.getByRole('link', { name: /return to settings/i }));
    expect(row('How you are learning')).toHaveAccessibleName(/helping family/i);
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }));
    expect(row('How you are learning')).toHaveAccessibleName(/learning for myself/i);
    expect(settingsMocks.updatePreferencesAsync).not.toHaveBeenCalled();
  });

  it('keeps a failed combined-save draft when XP refetches after compensation', async () => {
    settingsMocks.updatePreferencesAsync.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    choose('How you are learning', /helping family/i);
    choose('Preferred daily session', /15 minutes/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await screen.findByRole('alert');
    settingsMocks.xpData = { ...settingsMocks.xpData!, daily_goal_minutes: 15 };
    rerender(<MemoryRouter><SettingsPage /></MemoryRouter>);
    settingsMocks.xpData = { ...settingsMocks.xpData!, daily_goal_minutes: 10 };
    rerender(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(row('How you are learning')).toHaveAccessibleName(/helping family/i);
    expect(row('Preferred daily session')).toHaveAccessibleName(/15 minutes/i);
    expect(screen.getByRole('alert')).toHaveTextContent(/restored/i);
  });

  it('keeps a daily-session draft unsaved until the saved goal is available again', async () => {
    const { rerender } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    choose('How you are learning', /helping family/i);
    choose('Preferred daily session', /15 minutes/i);
    settingsMocks.xpData = null;
    settingsMocks.xpError = true;
    rerender(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled();
    expect(screen.getByText(/unsaved daily session is kept/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(settingsMocks.updateDailyGoal).not.toHaveBeenCalled();
    expect(settingsMocks.updatePreferencesAsync).not.toHaveBeenCalled();
    expect(row('Preferred daily session')).toHaveAccessibleName(/15 minutes/i);
    settingsMocks.xpData = { total_xp: 0, level: 1, xp_progress: 0, daily_goal_minutes: 10 };
    settingsMocks.xpError = false;
    rerender(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled();
    expect(row('How you are learning')).toHaveAccessibleName(/helping family/i);
  });

  it('opens one setting at a time, and closes it after a choice with the focus on its row', () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.queryByRole('group', { name: 'Reading support' })).not.toBeInTheDocument();
    fireEvent.click(row('How you are learning'));
    fireEvent.click(row('Reading support'));
    expect(row('How you are learning')).toHaveAttribute('aria-expanded', 'false');
    expect(row('Reading support')).toHaveAttribute('aria-expanded', 'true');
    const options = within(screen.getByRole('group', { name: 'Reading support' }));
    expect(options.getAllByRole('button')).toHaveLength(3);
    expect(options.getByRole('button', { name: /short text with audio/i })).toHaveAttribute('aria-pressed', 'true');

    const picked = options.getByRole('button', { name: /comfortable reading/i });
    picked.focus();
    fireEvent.click(picked);
    expect(row('Reading support')).toHaveFocus();
    expect(row('Reading support')).toHaveAttribute('aria-expanded', 'false');
    expect(row('Reading support')).toHaveAccessibleName('Reading support Comfortable reading Change');
  });

  it.each(['Save changes', 'Discard changes'])('goes back to the setting after "%s", which goes away', async name => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    choose('Reading support', /comfortable reading/i);
    screen.getByRole('button', { name }).focus();
    fireEvent.click(screen.getByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('button', { name })).not.toBeInTheDocument());
    expect(row('Reading support')).toHaveFocus();
  });

  it('does not show or save the choices of another account on the same device', async () => {
    const { rerender } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    choose('How you are learning', /helping family/i);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument();
    settingsMocks.accountKey = 'another-learner';
    act(() => scopeSettingsDrafts('another-learner'));
    rerender(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(row('How you are learning')).toHaveAccessibleName(/learning for myself/i);
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
    choose('Reading support', /comfortable reading/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(settingsMocks.updatePreferencesAsync).toHaveBeenCalledWith(expect.objectContaining({ learner_mode: 'self', reading_support: 'independent' })));
  });

  it('saves the current choices from the setup reminder, or leaves it', async () => {
    Object.assign(settingsMocks, { completed: false, reminder: true });
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss setup reminder' }));
    expect(settingsMocks.dismissReminder).toHaveBeenCalledOnce();
    expect(settingsMocks.updatePreferencesAsync).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save these settings' }));
    await waitFor(() => expect(settingsMocks.updatePreferencesAsync).toHaveBeenCalledWith(expect.objectContaining({ onboarding_completed: true, skill_level: 'beginner' })));
    expect(settingsMocks.updateDailyGoal).not.toHaveBeenCalled();
  });

  describe('a saved daily session that can no longer be chosen', () => {
    beforeEach(() => { settingsMocks.xpData = { ...settingsMocks.xpData!, daily_goal_minutes: 30 }; });

    it('is shown as it is, and any length can take its place', async () => {
      render(<MemoryRouter><SettingsPage /></MemoryRouter>);
      expect(row('Preferred daily session')).toHaveAccessibleName('Preferred daily session 30 minutes Change');
      expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
      fireEvent.click(row('Preferred daily session'));
      for (const option of within(screen.getByRole('group', { name: 'Preferred daily session' })).getAllByRole('button')) expect(option).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(row('Preferred daily session'));
      choose('Preferred daily session', /10 minutes/i);
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
      await waitFor(() => expect(settingsMocks.updateDailyGoal).toHaveBeenCalledWith(10));
    });

    it('is not said to be restored when it was not', async () => {
      settingsMocks.updatePreferencesAsync.mockRejectedValueOnce(new Error('offline'));
      settingsMocks.updateDailyGoal.mockImplementation(async (minutes: number) => { if (minutes === 30) throw new Error('refused'); });
      render(<MemoryRouter><SettingsPage /></MemoryRouter>);
      choose('How you are learning', /helping family/i);
      choose('Preferred daily session', /10 minutes/i);
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/daily session may have changed/i);
    });
  });
});
