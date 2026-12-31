/** Which part of the day to come back to. Kept in memory only, so closing the page forgets it. */
export const dayMemory: { index: number | null } = { index: null };

export const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
