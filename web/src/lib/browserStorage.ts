/**
 * Browser storage is optional. Safari and Chrome profiles can temporarily
 * reject access (privacy settings, a damaged profile, or quota failures), so
 * learner-facing flows must keep working without it.
 *
 * Failed mutations deliberately do not create shadow state. Native storage
 * events do not carry enough ordering information to reconcile an in-memory
 * value safely across cached app versions or multiple tabs. Callers keep their
 * immediate UI state in React and can use the boolean result when persistence
 * status matters.
 */
const safeStorage = (open: () => Storage) => ({
  get(key: string): string | null {
    try {
      return open().getItem(key);
    } catch {
      return null;
    }
  },

  set(key: string, value: string): boolean {
    try {
      open().setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },

  remove(key: string): boolean {
    try {
      open().removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
});

export const browserStorage = safeStorage(() => window.localStorage);

/**
 * For someone without an account: kept through a reload, gone when the tab
 * closes. The next person at a shared computer finds nothing.
 */
export const tabStorage = safeStorage(() => window.sessionStorage);

/** A visitor's lesson, typed answers and looked-up words go when someone signs in, so they aren't there after that person signs out. */
export function clearGuestLessons() {
  try {
    Object.keys(window.sessionStorage)
      .filter(key => /^hafagpt_(lesson_resume_v1_guest_|quiz_anonymous_|recent_words_v1_guest$)/.test(key))
      .forEach(key => tabStorage.remove(key));
  } catch { /* No storage, so nothing was kept. */ }
}
