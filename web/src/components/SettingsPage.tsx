import { useEffect, useRef, useState } from 'react';
import { Check, HelpCircle, Monitor, Moon, Shield, Sun, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  CONFIDENCE_OPTIONS,
  DAILY_GOAL_OPTIONS,
  DEFAULT_DAILY_SESSION_MINUTES,
  LEARNER_MODE_OPTIONS,
  LEARNING_GOAL_OPTIONS,
  READING_SUPPORT_OPTIONS,
  type DailyGoalMinutes,
} from '../data/learningPreferences';
import { useTheme } from '../hooks/useTheme';
import { isSettingsSavePending, useSettingsDraft } from '../hooks/useSettingsDraft';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { getLevelInfo, useUpdateDailyGoal, useXP } from '../hooks/useXP';
import { AuthButton } from './AuthButton';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell } from './LearnerPage';
import { CONFIDENCE_ICONS, GOAL_ICONS, MODE_ICONS, READING_ICONS, SESSION_ICON } from './preferences/icons';
import { PreferenceRow } from './preferences/PreferenceRow';
import { YourPlan } from './YourPlan';

const LOOKS = [
  { value: 'system', title: 'System', icon: Monitor },
  { value: 'light', title: 'Light', icon: Sun },
  { value: 'dark', title: 'Dark', icon: Moon },
] as const;
const HELP = [
  { to: '/support', title: 'Help & support', icon: HelpCircle },
  { to: '/privacy', title: 'Privacy policy', icon: Shield },
];
const heading = 'text-xl font-bold';
const linkRow = 'flex min-h-14 items-center gap-3 rounded-xl py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role';
const round = 'flex h-11 w-11 flex-none items-center justify-center rounded-full bg-coral-100 text-coral-700';

export function SettingsPage() {
  const { preference, setTheme } = useTheme();
  const { preferences, accountKey, updatePreferencesAsync, isUpdating, showOnboardingReminder, dismissOnboardingReminder } = useUserPreferences();
  const { draft, updateDraft, clearDraft, isCurrent } = useSettingsDraft(accountKey);
  const { data: xpData, isLoading: isLoadingXP, isError: isXPError } = useXP();
  const updateDailyGoal = useUpdateDailyGoal();
  // As it is saved, also when it's an older length that can't be chosen any more.
  const savedSessionMinutes = xpData?.daily_goal_minutes ?? DEFAULT_DAILY_SESSION_MINUTES;

  // Only edited fields override newly loaded server values. A goal refetch must
  // never reset unrelated choices during a save/rollback transaction.
  const skillLevel = draft?.skill_level ?? preferences.skill_level;
  const learningGoal = draft?.learning_goal ?? preferences.learning_goal;
  const learnerMode = draft?.learner_mode ?? preferences.learner_mode;
  const readingSupport = draft?.reading_support ?? preferences.reading_support;
  const sessionMinutes = draft?.sessionMinutes ?? savedSessionMinutes;
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const lastRow = useRef('mode');
  const row = (id: string) => ({ id: `setting-${id}`, open: open === id, onOpen: (shown: boolean) => { lastRow.current = id; setOpen(shown ? id : null); }, disabled: isSaving });
  const bar = useRef<HTMLDivElement>(null);
  /** The bar with Save and Discard goes away, so someone at a keyboard goes on from the setting they changed. */
  const leaveBar = () => {
    if (document.activeElement === document.body || bar.current?.contains(document.activeElement)) document.getElementById(`setting-${lastRow.current}`)?.focus({ preventScroll: true });
  };
  const saveError = draft?.saveError ?? '';
  const isSaving = isUpdating || updateDailyGoal.isPending || Boolean(draft?.savePending);

  useEffect(() => {
    if (!saved) return undefined;
    const timer = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const metadataHasChanges = skillLevel !== preferences.skill_level
    || learningGoal !== preferences.learning_goal
    || learnerMode !== preferences.learner_mode
    || readingSupport !== preferences.reading_support;
  const dailyGoalIsAvailable = Boolean(xpData);
  const goalHasChanges = dailyGoalIsAvailable && sessionMinutes !== savedSessionMinutes;
  const hasUnloadedGoalDraft = draft?.sessionMinutes !== undefined && !dailyGoalIsAvailable;
  const hasChanges = metadataHasChanges || goalHasChanges;
  const barShown = hasChanges || Boolean(draft);
  // The bar takes two lines or six, by screen and text size. The page ends above it, and so does whatever has the focus.
  useEffect(() => {
    const page = document.getElementById('root');
    if (!barShown || !bar.current || !page || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(([entry]) => {
      page.style.setProperty('--save-bar', `${entry.target.getBoundingClientRect().height}px`);
      page.style.scrollPaddingBottom = 'calc(var(--save-bar) + var(--tab-bar) + 1rem)';
    });
    watcher.observe(bar.current, { box: 'border-box' });
    return () => { watcher.disconnect(); page.style.removeProperty('--save-bar'); page.style.scrollPaddingBottom = ''; };
  }, [barShown]);

  const handleSave = async () => {
    if (isSaving || isSettingsSavePending(accountKey) || hasUnloadedGoalDraft) return;

    let goalWasUpdated = false;
    let succeeded = false;
    updateDraft({ savePending: true, saveError: '' });
    try {
      updateDraft({ saveError: '' });
      setSaved(false);
      if (goalHasChanges) {
        await updateDailyGoal.mutateAsync(sessionMinutes);
        goalWasUpdated = true;
        if (!isCurrent()) return;
      }
      if (metadataHasChanges || !preferences.onboarding_completed) {
        await updatePreferencesAsync({
          skill_level: skillLevel,
          learning_goal: learningGoal,
          learner_mode: learnerMode,
          reading_support: readingSupport,
          ...(!preferences.onboarding_completed ? { onboarding_completed: true } : {}),
        });
      }
      succeeded = true;
      setSaved(true);
    } catch {
      if (!isCurrent()) return;
      if (goalWasUpdated && (metadataHasChanges || !preferences.onboarding_completed)) {
        try {
          await updateDailyGoal.mutateAsync(savedSessionMinutes);
          updateDraft({ saveError: 'We could not save all your preferences, so we restored your previous daily session. Reload to confirm your other choices before trying again.' });
        } catch {
          updateDraft({ saveError: 'We could not finish or undo every change. Your daily session may have changed. Reload this page to check your saved settings before trying again.' });
        }
      } else {
        updateDraft({ saveError: 'We could not save or confirm your changes. Reload this page to check your saved settings before trying again.' });
      }
    } finally {
      if (succeeded) { leaveBar(); clearDraft(); }
      else updateDraft({ savePending: false });
    }
  };

  const handleReset = () => { leaveBar(); clearDraft(); setSaved(false); };

  return (
    <LearnerPageShell className={barShown ? '!pb-[calc(var(--save-bar,9rem)+var(--tab-bar)+1.5rem)]' : ''}>
      <LearnerPageHeader
        title="Settings"
        subtitle="Choose how HåfaGPT supports your learning."
        backTo="/"
        backLabel="Back to My day"
        maxWidthClassName="max-w-3xl"
        trailing={<div className="topmenu:hidden"><AuthButton /></div>}
        showThemeToggle={false}
      />

      <main className="mx-auto max-w-3xl space-y-8 px-4 pb-6 pt-4 sm:pt-6">
        {showOnboardingReminder && (
          <section aria-labelledby="setup-reminder-title" className="rounded-2xl bg-cream-100 p-4 dark:bg-brown-900">
            <h2 id="setup-reminder-title" className={heading}>Make learning fit you</h2>
            <p className="mt-1 text-base">Setup is optional. Choose your learning settings below, or save the current choices when you are ready.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void handleSave()} disabled={isSaving || isLoadingXP || hasUnloadedGoalDraft}>Save these settings</Button>
              <Button variant="quiet" onClick={dismissOnboardingReminder}>Dismiss setup reminder</Button>
            </div>
          </section>
        )}

        <section aria-labelledby="settings-style">
          <h2 id="settings-style" className={heading}>Make practice feel right</h2>
          <p className="text-base text-muted">HåfaGPT does not need a child’s name, age, or school.</p>
          <ul className="mt-1">
            <PreferenceRow {...row('mode')} label="How you are learning" options={LEARNER_MODE_OPTIONS} icons={MODE_ICONS} chosen={learnerMode} onChoose={learner_mode => updateDraft({ learner_mode })} />
            <PreferenceRow {...row('reading')} label="Reading support" options={READING_SUPPORT_OPTIONS} icons={READING_ICONS} chosen={readingSupport} onChoose={reading_support => updateDraft({ reading_support })} />
          </ul>
        </section>

        <section aria-labelledby="settings-plan">
          <h2 id="settings-plan" className={heading}>Set your pace and focus</h2>
          <p className="text-base text-muted">These choices shape recommendations while keeping every lesson, story, game, and tool available.</p>
          <ul className="mt-1">
            <PreferenceRow {...row('confidence')} label="Chamorro confidence" options={CONFIDENCE_OPTIONS} icons={CONFIDENCE_ICONS} chosen={skillLevel} onChoose={skill_level => updateDraft({ skill_level })} />
            <PreferenceRow {...row('goal')} label="Primary goal" options={LEARNING_GOAL_OPTIONS} icons={GOAL_ICONS} chosen={learningGoal} onChoose={learning_goal => updateDraft({ learning_goal })} />
            <PreferenceRow {...row('session')} label="Preferred daily session" options={DAILY_GOAL_OPTIONS} icons={SESSION_ICON} chosen={sessionMinutes as DailyGoalMinutes} other={`${sessionMinutes} minutes`} onChoose={sessionMinutes => updateDraft({ sessionMinutes })}
              unknown={dailyGoalIsAvailable || hasUnloadedGoalDraft ? undefined : isLoadingXP ? 'Loading…' : 'Not loaded'} disabled={isSaving || !dailyGoalIsAvailable}>
              {hasUnloadedGoalDraft && <p role="status" className="pb-3 text-base text-amber-800 dark:text-amber-200">Your unsaved daily session is kept. Save changes once your saved daily session can load.</p>}
              {isXPError && !xpData && <p role="alert" className="pb-3 text-base font-medium text-amber-800 dark:text-amber-200">Your saved daily session could not load, so it will not be changed. Reload this page to try again.</p>}
            </PreferenceRow>
            {xpData ? (
              <li>
                <Link to="/dashboard" aria-label={`View learning progress, level ${xpData.level}, ${xpData.total_xp} total XP`} className={`${linkRow} min-h-[4.5rem] bigtext:flex-wrap`}>
                  <span className={round}><Zap className="h-6 w-6" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1 break-words bigtext:order-last bigtext:basis-full">
                    <span className="block text-base leading-snug text-muted">Learning progress</span>
                    <span className="block text-lg font-bold leading-snug">Level {xpData.level} · {getLevelInfo(xpData.level).title}</span>
                    <span className="block text-base leading-snug text-muted">{xpData.total_xp.toLocaleString()} total XP</span>
                  </span>
                  <span className="flex-none text-base font-semibold text-coral-700 bigtext:ml-auto">View</span>
                </Link>
              </li>
            ) : isLoadingXP ? <li className="min-h-[4.5rem] py-5 text-base text-muted"><span role="status">Loading learning progress…</span></li> : null}
          </ul>
        </section>

        <section aria-labelledby="settings-look">
          <h2 id="settings-look" className={heading}>Appearance</h2>
          <p className="text-base text-muted">Follow your device or choose an appearance. Changes save automatically.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 bigtext:grid-cols-1" role="group" aria-label="Appearance">
            {LOOKS.map(({ value, title, icon: Icon }) => (
              <button key={value} type="button" aria-pressed={preference === value} onClick={() => { void setTheme(value); }}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 px-2 upto-[359px]:flex-col upto-[359px]:gap-0.5 upto-[359px]:py-1.5 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${preference === value ? 'border-coral-600 bg-coral-100' : 'border-cream-300 dark:border-brown-700'}`}>
                <Icon className="h-5 w-5 flex-none" aria-hidden="true" />{title}
              </button>
            ))}
          </div>
        </section>

        <YourPlan />

        <section aria-labelledby="settings-help">
          <h2 id="settings-help" className={heading}>Help and privacy</h2>
          <ul className="mt-1 divide-y divide-cream-300 dark:divide-brown-700">
            {HELP.map(({ to, title, icon: Icon }) => (
              <li key={to}><Link to={to} className={linkRow}><span className={round}><Icon className="h-6 w-6" aria-hidden="true" /></span><span className="min-w-0 break-words text-lg font-semibold">{title}</span></Link></li>
            ))}
          </ul>
        </section>
      </main>

      {barShown && (
        <div ref={bar} className="above-bottom-nav fixed left-0 right-0 z-40 max-h-[60dvh] overflow-y-auto border-t bigtext:max-h-[45dvh] short:!max-h-[50dvh] border-cream-300 bg-surface px-4 pb-3 pt-3 dark:border-brown-700 short:!px-[16px] short:!pt-[8px] short:!pb-[max(8px,env(safe-area-inset-bottom))] short:[&_.action-button]:!min-h-[48px] short:[&_.action-button]:!text-[min(1.0625rem,3vw)] short:[&_.action-button]:!whitespace-nowrap short:[&_.action-button]:!py-1 sm:pb-[max(.75rem,env(safe-area-inset-bottom))]">
          {/* With large text the buttons come first, so Save is in sight without scrolling. Only what went wrong comes before them. */}
          <div className="mx-auto flex max-w-3xl flex-col short:!flex-row short:flex-wrap short:items-center short:gap-x-[12px]">
            {saveError && <p role="alert" className="mb-2 text-base font-semibold text-red-700 short:basis-full bigtext:-order-2 dark:text-red-300">{saveError}</p>}
            {!saveError && <p role="status" className="mb-2 text-base leading-snug short:!mb-0 short:min-w-0 short:flex-1 short:!text-[min(1rem,2.2vw)]">Unsaved choices stay here as you move around the app. Save before closing or reloading.</p>}
            <div className="flex gap-2 bigtext:-order-1 bigtext:mb-3 bigtext:flex-col-reverse short:!order-none short:!mb-0 short:!flex-row">
              <Button variant="secondary" size="large" onClick={handleReset} disabled={isSaving} className="flex-1 sm:flex-none">Discard changes</Button>
              <Button size="large" onClick={handleSave} disabled={isSaving || isLoadingXP || hasUnloadedGoalDraft} className="flex-1">{isSaving ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </div>
        </div>
      )}

      {saved && !hasChanges && (
        <div role="status" className="learner-toast-offset fixed left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-xl bg-green-700 px-4 py-3 text-white shadow-lg">
          <Check className="h-5 w-5" aria-hidden="true" />
          <span className="font-semibold">Preferences saved</span>
        </div>
      )}
    </LearnerPageShell>
  );
}

export default SettingsPage;
