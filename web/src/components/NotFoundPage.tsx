import { Link } from 'react-router-dom';
import { BookOpen, Compass, Home } from 'lucide-react';
import { PublicPage } from './PublicPage';

export function NotFoundPage() {
  return (
    <PublicPage title="We couldn't find that page." subtitle="The link may be mistyped or out of date. Your progress and saved work are safe." icon={Compass} maxWidthClassName="max-w-2xl">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link to="/" className="action-button action-primary min-h-11">
            <Home className="h-4 w-4" aria-hidden="true" />
            Go to My day
        </Link>
        <Link to="/vocabulary" className="action-button action-secondary min-h-11">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Search the dictionary
        </Link>
      </div>
    </PublicPage>
  );
}
