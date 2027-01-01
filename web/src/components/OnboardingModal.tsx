import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import {
  CONFIDENCE_OPTIONS,
  DAILY_SESSION_OPTIONS,
  LEARNER_MODE_OPTIONS,
  LEARNING_GOAL_OPTIONS,
  READING_SUPPORT_OPTIONS,
  DailySessionMinutes,
  DEFAULT_DAILY_SESSION_MINUTES,
  LearnerMode,
  LearningGoal,
  ReadingSupport,
  SkillLevel,
} from '../data/learningPreferences';
import {
  DEFAULT_PREFERENCES,
  OnboardingPreferences,
  useUserPreferences,
} from '../hooks/useUserPreferences';
import { useUpdateDailyGoal } from '../hooks/useXP';
import { Button } from './Button';
import { CONFIDENCE_ICONS, GOAL_ICONS, MODE_ICONS, READING_ICONS, SESSION_ICON } from './preferences/icons';
import { PreferenceChoice } from './preferences/PreferenceChoice';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountKey?: string;
}

const STEP_COPY = [
  {
    title: 'How will you use HåfaGPT?',
    subtitle: 'Choose what fits today. You can change this anytime.',
  },
  {
    title: 'What reading support feels best?',
    subtitle: 'This changes how much listening and text we show first.',
  },
  {
    title: 'How confident are you with Chamorro?',
    subtitle: 'An honest starting point helps us choose the right pace.',
  },
  {
    title: 'What would you most like to do?',
    subtitle: 'We will use this to prioritize your daily practice.',
  },
  {
    title: 'How long should a daily session be?',
    subtitle: 'A small routine is enough. You can always do more.',
  },
] as const;

export function OnboardingModal({ isOpen, onClose, accountKey }: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const [learnerMode, setLearnerMode] = useState<LearnerMode>(DEFAULT_PREFERENCES.learner_mode);
  const [readingSupport, setReadingSupport] = useState<ReadingSupport>(DEFAULT_PREFERENCES.reading_support);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(DEFAULT_PREFERENCES.skill_level);
  const [learningGoal, setLearningGoal] = useState<LearningGoal>(DEFAULT_PREFERENCES.learning_goal);
  const [sessionMinutes, setSessionMinutes] = useState<DailySessionMinutes>(DEFAULT_DAILY_SESSION_MINUTES);
  const [saveError, setSaveError] = useState('');
  const dialogRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const saveInFlight = useRef(false);
  const activeSessionRef = useRef({ accountKey, isOpen, generation: 0 });
  if (
    activeSessionRef.current.accountKey !== accountKey
    || activeSessionRef.current.isOpen !== isOpen
  ) {
    activeSessionRef.current = {
      accountKey,
      isOpen,
      generation: activeSessionRef.current.generation + 1,
    };
  }
  const { completeOnboarding, dismissOnboarding, isUpdating } = useUserPreferences();
  const updateDailyGoal = useUpdateDailyGoal();
  const isSaving = isUpdating || updateDailyGoal.isPending;

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    setLearnerMode(DEFAULT_PREFERENCES.learner_mode);
    setReadingSupport(DEFAULT_PREFERENCES.reading_support);
    setSkillLevel(DEFAULT_PREFERENCES.skill_level);
    setLearningGoal(DEFAULT_PREFERENCES.learning_goal);
    setSessionMinutes(DEFAULT_DAILY_SESSION_MINUTES);
    setSaveError('');
  }, [accountKey, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    return () => {
      const target = previousFocus && previousFocus !== document.body && previousFocus.isConnected
        ? previousFocus : document.querySelector<HTMLElement>('main h1, main h2, h1, main');
      if (!target) return;
      const hadTabIndex = target.hasAttribute('tabindex');
      if (!hadTabIndex) target.setAttribute('tabindex', '-1');
      window.requestAnimationFrame(() => {
        if (!target.isConnected) return;
        target.focus({ preventScroll: true });
        if (!hadTabIndex) target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
      });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    contentRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [isOpen, step]);

  if (!isOpen) return null;

  const selectedPreferences: OnboardingPreferences = {
    learner_mode: learnerMode,
    reading_support: readingSupport,
    skill_level: skillLevel,
    learning_goal: learningGoal,
    daily_session_minutes: sessionMinutes,
  };

  const saveAndClose = async (preferences: OnboardingPreferences) => {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    const savingForGeneration = activeSessionRef.current.generation;
    setSaveError('');
    try {
      // Sync the counter-owning XP goal before marking onboarding complete. If
      // that request fails, the learner can retry without a partially-complete
      // onboarding record silently closing this dialog.
      await updateDailyGoal.mutateAsync(preferences.daily_session_minutes);
      if (activeSessionRef.current.generation !== savingForGeneration) return;
      await completeOnboarding(preferences);
      if (activeSessionRef.current.generation === savingForGeneration) {
        onClose();
      }
    } catch {
      if (activeSessionRef.current.generation === savingForGeneration) {
        setSaveError('We could not save your choices. Please try again.');
      }
    } finally {
      saveInFlight.current = false;
    }
  };

  const handleContinue = () => {
    if (step < STEP_COPY.length - 1) {
      setSaveError('');
      setStep((current) => current + 1);
      return;
    }
    void saveAndClose(selectedPreferences);
  };

  const handleSkip = () => {
    activeSessionRef.current.generation += 1;
    dismissOnboarding();
    onClose();
  };

  const copy = STEP_COPY[step];

  const keepFocusInDialog = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); handleSkip(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    // The whole screen of a phone, and a window on anything larger.
    <div className="fixed inset-0 z-50 flex justify-center bg-surface sm:items-center sm:bg-brown-950/55 sm:p-5">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-subtitle"
        onKeyDown={keepFocusInDialog}
        className="flex h-[100dvh] w-full flex-col overflow-y-auto bg-surface text-ink sm:h-auto sm:max-h-[94dvh] sm:max-w-xl sm:rounded-3xl"
      >
        <div data-area="setup" className="page-bar flex-none px-4 pb-4 pt-[max(.5rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <p className="min-w-0 break-words text-base font-semibold">Make HåfaGPT yours</p>
            <div className="flex flex-none items-center gap-3">
              <span className="text-base">{step + 1} of {STEP_COPY.length}</span>
              <button type="button" onClick={handleSkip} aria-label="Close setup" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role"><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {STEP_COPY.map((_, index) => <span key={index} className={`h-2 flex-1 rounded-full ${index <= step ? 'bg-coral-600' : 'bg-surface'}`} />)}
          </div>
          <h2 id="onboarding-title" className="mt-4 text-balance text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{copy.title}</h2>
          <p id="onboarding-subtitle" className="mt-1 text-base leading-snug">{copy.subtitle}</p>
        </div>

        <div ref={contentRef} className="min-h-[12rem] flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 bigtext:flex-none bigtext:overflow-visible short:flex-none short:overflow-visible sm:px-6">
          <div className="space-y-2">
            {step === 0 && LEARNER_MODE_OPTIONS.map((option) => (
              <PreferenceChoice key={option.id} {...option} icon={MODE_ICONS[option.id]} selected={learnerMode === option.id} onSelect={setLearnerMode} />
            ))}
            {step === 1 && READING_SUPPORT_OPTIONS.map((option) => (
              <PreferenceChoice key={option.id} {...option} icon={READING_ICONS[option.id]} selected={readingSupport === option.id} onSelect={setReadingSupport} />
            ))}
            {step === 2 && CONFIDENCE_OPTIONS.map((option) => (
              <PreferenceChoice key={option.id} {...option} icon={CONFIDENCE_ICONS[option.id]} selected={skillLevel === option.id} onSelect={setSkillLevel} />
            ))}
            {step === 3 && LEARNING_GOAL_OPTIONS.map((option) => (
              <PreferenceChoice key={option.id} {...option} icon={GOAL_ICONS[option.id]} selected={learningGoal === option.id} onSelect={setLearningGoal} />
            ))}
            {step === 4 && DAILY_SESSION_OPTIONS.map((option) => (
              <PreferenceChoice key={option.id} {...option} icon={SESSION_ICON} selected={sessionMinutes === option.id} onSelect={setSessionMinutes} />
            ))}
          </div>
          {saveError && <p role="alert" className="mt-4 text-base font-semibold text-red-700 dark:text-red-300">{saveError}</p>}
          <p className="mt-4 text-base text-muted">No name, age, or school information needed</p>
        </div>

        <footer className="sticky bottom-0 flex flex-none items-center gap-2 border-t border-cream-300 bg-surface px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 bigtext:static bigtext:flex-wrap dark:border-brown-700 sm:px-6">
          {step > 0 && <Button variant="quiet" size="large" onClick={() => setStep((current) => current - 1)} disabled={isSaving} aria-label="Go back" className="!px-3"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>}
          <Button variant="quiet" size="large" onClick={handleSkip} className="!px-3">Skip for now</Button>
          <Button size="large" onClick={handleContinue} disabled={isSaving} className="ml-auto min-w-[9rem] flex-1 sm:flex-none">{isSaving ? 'Saving…' : step === STEP_COPY.length - 1 ? 'Start learning' : 'Continue'}</Button>
        </footer>
      </section>
    </div>
  );
}

export default OnboardingModal;
