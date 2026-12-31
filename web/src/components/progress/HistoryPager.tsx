import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../Button';

/** From one page of a history to the next. */
export function HistoryPager({ label, page, pagination, onPage }: {
  label: string;
  page: number;
  pagination: { page: number; total_pages: number; has_next: boolean; has_prev: boolean };
  onPage: (page: number) => void;
}) {
  if (pagination.total_pages <= 1) return null;
  return (
    <nav className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-label={label}>
      <p className="text-base text-muted">Page {pagination.page} of {pagination.total_pages}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => onPage(Math.max(1, page - 1))} disabled={!pagination.has_prev}><ChevronLeft className="h-5 w-5" aria-hidden="true" /> Previous</Button>
        <Button variant="secondary" onClick={() => onPage(page + 1)} disabled={!pagination.has_next}>Next <ChevronRight className="h-5 w-5" aria-hidden="true" /></Button>
      </div>
    </nav>
  );
}
