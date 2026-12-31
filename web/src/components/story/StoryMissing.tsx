import type { ReactNode } from 'react';
import { LearnerPageHeader, LearnerPageShell } from '../LearnerPage';

/** A story that can't be shown, with why and where to go instead. */
export function StoryMissing({ title, backTo = '/stories', children }: { title: string; backTo?: string; children?: ReactNode }) {
  return (
    <LearnerPageShell>
      <LearnerPageHeader title={title} backTo={backTo} backLabel="Back to stories" />
      <main className="mx-auto max-w-5xl px-4 py-6 text-base">
        <div className="max-w-prose space-y-4">{children ?? <p>It may have moved. All our stories are on the list.</p>}</div>
      </main>
    </LearnerPageShell>
  );
}
