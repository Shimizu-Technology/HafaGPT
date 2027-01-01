import { ArrowRight, ChevronDown, ExternalLink, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { WIDE } from './LearnerPage';
import { PublicPage } from './PublicPage';

const faqs = [
  {
    question: 'Is HåfaGPT free to use?',
    answer: 'A free plan is available. Visit the plans page for the current limits and options; those details may change as the service and its operating costs evolve.',
  },
  {
    question: 'How accurate is the AI tutor?',
    answer: 'HåfaGPT retrieves from governed Chamorro references and shows citations when sources are available, but AI can still misunderstand a phrase or make a mistake. Check important school, cultural, medical, legal, or official information with the cited source or a knowledgeable speaker.',
  },
  {
    question: 'Can I use HåfaGPT offline?',
    answer: 'Some pages and assets may remain available after you load them, but AI chat, account syncing, and any content that has not already loaded require an internet connection.',
  },
  {
    question: 'How do I request account deletion?',
    answer: 'Email support@shimizu-technology.com from the address connected to your account. We will confirm the request and explain the next steps.',
  },
];

const heading = 'text-2xl font-bold tracking-tight';
const line = 'border-b border-cream-300 dark:border-brown-700';
const row = 'flex min-h-14 items-center justify-between gap-3 rounded-lg py-3 text-lg font-semibold leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role';
const arrow = 'h-5 w-5 flex-none text-coral-700';

export default function SupportPage() {
  return (
    <PublicPage title="Support" titleAs="p" subtitle="Answers, account help, and a direct way to reach us" maxWidthClassName={WIDE}>
      <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
        <section>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">How can we help?</h1>
          <p className="mt-3 max-w-prose text-lg leading-relaxed">
            A real person reads every message. Ask about a school message, report something that did not work, suggest a feature, or request help with your account.
          </p>
          <a href="mailto:support@shimizu-technology.com" className="action-button action-primary mt-5 min-h-[3.25rem] px-6 text-[1.0625rem]">
            <Mail className="h-5 w-5" aria-hidden="true" />
            Email support
          </a>
          <p className="mt-2 break-words text-base text-muted [overflow-wrap:anywhere]">support@shimizu-technology.com</p>
        </section>

        <section className="lg:row-span-2">
          <h2 className={heading}>Frequently asked questions</h2>
          <div className="mt-2">
            {faqs.map((faq) => (
              <details key={faq.question} className={`group ${line}`}>
                <summary className={`${row} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                  {faq.question}
                  <ChevronDown className={`${arrow} transition-transform motion-reduce:transition-none group-open:rotate-180`} aria-hidden="true" />
                </summary>
                <p className="max-w-prose pb-5 pr-8 text-base leading-relaxed text-muted">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className={heading}>Helpful links</h2>
          <ul className="mt-2">
            <li className={line}><Link to="/about" className={row}>About HåfaGPT <ArrowRight className={arrow} aria-hidden="true" /></Link></li>
            <li className={line}><Link to="/privacy" className={row}>Privacy policy <ArrowRight className={arrow} aria-hidden="true" /></Link></li>
            <li className={line}><Link to="/pricing" className={row}>Plans and limits <ArrowRight className={arrow} aria-hidden="true" /></Link></li>
            <li className={line}><a href="https://shimizu-technology.com" target="_blank" rel="noopener noreferrer" className={row}>Shimizu Technology <ExternalLink className={arrow} aria-hidden="true" /></a></li>
          </ul>
        </section>
      </div>
    </PublicPage>
  );
}
