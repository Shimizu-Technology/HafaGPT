import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Keep element types stable while content grows so touch targets and history DOM survive.
const PARTS: Components = {
  p: ({ children }) => <p className="my-2.5 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <h1 className="mb-2 mt-5 text-xl font-bold leading-snug first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-2 mt-5 text-lg font-bold leading-snug first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1.5 mt-4 font-bold leading-snug first:mt-0">{children}</h3>,
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-coral-700 underline underline-offset-4">{children}</a>,
  ul: ({ children }) => <ul className="my-2.5 ml-5 list-disc space-y-1.5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 ml-5 list-decimal space-y-1.5">{children}</ol>,
  li: ({ children }) => <li>{children}</li>,
  pre: ({ children }) => <pre className="my-3 max-w-full overflow-x-hidden rounded-xl bg-surface-subtle p-4">{children}</pre>,
  code: ({ className, children }) => className
    // A block between three backticks wraps its long lines.
    ? <code className="block whitespace-pre-wrap break-words font-mono">{children}</code>
    : <code className="break-words rounded bg-surface-subtle px-1.5 py-0.5 font-mono">{children}</code>,
  blockquote: ({ children }) => <blockquote className="my-2.5 border-l-4 border-teal-500 pl-4">{children}</blockquote>,
  hr: () => <hr className="my-5 border-cream-300 dark:border-brown-700" />,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-2xl border border-cream-300 dark:border-brown-700"><table className="min-w-full">{children}</table></div>
  ),
  thead: ({ children }) => <thead className="bg-surface-subtle">{children}</thead>,
  tbody: ({ children }) => <tbody className="divide-y divide-cream-300 dark:divide-brown-700">{children}</tbody>,
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => <th className="px-3 py-2.5 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="px-3 py-2.5 align-top">{children}</td>,
};
const PLUGINS = [remarkGfm];

/** A reply of the tutor, in the chat and on the page someone shared. */
export function ReplyText({ children }: { children: string }) {
  return <ReactMarkdown remarkPlugins={PLUGINS} components={PARTS}>{children}</ReactMarkdown>;
}
