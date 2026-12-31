import type { ReactNode } from 'react';
import { useUser } from '@clerk/clerk-react';
import { useParams } from 'react-router-dom';
import { mayHaveClerkSession } from '../lib/clerkSessionHint';
import { isOpenLesson } from '../lib/openLesson';
import { ProtectedRoute } from './ProtectedRoute';

/**
 * A page a visitor may use without an account. Only a possible returning
 * account waits for the sign-in check, so it never sees the visitor's version.
 */
export function OpenRoute({ children }: { children: ReactNode }) {
  const { isLoaded } = useUser();
  return !isLoaded && mayHaveClerkSession() ? <ProtectedRoute>{children}</ProtectedRoute> : <>{children}</>;
}

/** The first lesson is open to everyone; every other one keeps the sign-in gate. */
export function LessonRoute({ children }: { children: ReactNode }) {
  const { topicId } = useParams<{ topicId: string }>();
  const Guard = isOpenLesson(topicId) ? OpenRoute : ProtectedRoute;
  return <Guard>{children}</Guard>;
}
