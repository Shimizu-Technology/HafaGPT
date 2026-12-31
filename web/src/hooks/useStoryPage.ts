import { useSearchParams } from 'react-router-dom';

/** The page being read, counted from 0. It is in the address, so a reload or a shared link opens the same one. */
export function useStoryPage(pages: number) {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('page')) - 1;
  const page = Number.isInteger(asked) && asked > 0 ? Math.min(asked, Math.max(0, pages - 1)) : 0;
  const goTo = (next: number) => setParams(now => {
    if (next > 0) now.set('page', String(next + 1)); else now.delete('page');
    return now;
  }, { replace: true });
  return [page, goTo] as const;
}
