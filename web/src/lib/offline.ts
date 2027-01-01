/** Clerk gives no token when the sign-in is over, and also when it can't refresh one offline. */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
export const offlineTokenError = () => new TypeError('Sign-in token unavailable offline');
