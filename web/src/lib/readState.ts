/** The server answered that this doesn't exist. Any other failure means we don't know. */
export class NotFoundError extends Error {}

/**
 * A read that fails when it can't be made. By default a query started offline waits
 * silently: no data, no error, and not loading, which a page can mistake for "nothing there".
 */
export const failsWhenOffline = { networkMode: 'always', refetchOnReconnect: true } as const;

export const retryUnlessMissing = (failures: number, error: Error) => !(error instanceof NotFoundError) && failures < 1;
