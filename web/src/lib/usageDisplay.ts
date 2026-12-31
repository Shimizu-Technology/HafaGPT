/** An unknown limit keeps the line's height and says nothing. */
export function formatUsageSummary(count: number, limit: number | undefined): string {
  if (limit === undefined) return '\u00a0';
  if (limit < 0 || !Number.isFinite(limit)) return 'Unlimited today';
  return `${count}/${limit} used today`;
}
