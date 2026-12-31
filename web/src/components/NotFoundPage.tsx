import { Link } from 'react-router-dom';
import { BookOpen, Compass, Home } from 'lucide-react';
import { PublicPage } from './PublicPage';

export function NotFoundPage() {
  return (
    <PublicPage title="Page not found" titleAs="p" subtitle="This link doesn't lead anywhere yet" icon={Compass} maxWidthClassName="max-w-2xl">
      <section aria-labelledby="not-found-heading" className="space-y-4">
        <h1 id="not-found-heading" className="text-2xl font-bold text-brown-950 dark:text-cream-100">
          We couldn't find that page.
        </h1>
        <p className="text-base text-brown-700 dark:text-brown-100">
          The link may be mistyped or out of date. Your progress and saved work are safe.
        </p>
        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Link to="/" className="action-button action-primary min-h-11">
            <Home className="h-4 w-4" aria-hidden="true" />
            Go to My day
          </Link>
          <Link to="/vocabulary" className="action-button action-secondary min-h-11">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Search the dictionary
          </Link>
        </div>
      </section>
    </PublicPage>
  );
}
