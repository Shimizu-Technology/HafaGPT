import { WIDE } from './LearnerPage';
import { PublicPage } from './PublicPage';

export default function PrivacyPolicy() {
  return (
    <PublicPage title="Privacy policy" subtitle="What HåfaGPT collects, why, and the choices you have" maxWidthClassName={WIDE}>
        <article className="max-w-[44rem] text-base leading-relaxed sm:text-lg sm:leading-relaxed">
          
          {/* Last Updated */}
          <p className="mb-6 text-base text-muted">
            Last updated: August 18, 2026
          </p>

          {/* Introduction */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Introduction
            </h2>
            <p>
              HåfaGPT is committed to protecting your privacy. 
              This Privacy Policy explains how we collect, use, and safeguard your information 
              when you use our Chamorro language learning application.
            </p>
          </section>

          {/* Information We Collect */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Information We Collect
            </h2>
            <div className="space-y-5">
              <div>
                <h3 className="mb-1 text-lg font-semibold sm:text-xl">Account Information</h3>
                <p>
                  When you create an account, we collect your email address and name through our 
                  authentication provider (Clerk). This is used to identify you and save your learning progress.
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-lg font-semibold sm:text-xl">Learning Data</h3>
                <p>
                  We store your quiz results, game scores, the days you practice, conversation history, and learning preferences 
                  to personalize your experience and track your progress.
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-lg font-semibold sm:text-xl">Usage Information</h3>
                <p>
                  We collect limited product analytics, such as page visits and explicitly allowlisted
                  learning events, along with privacy-masked session replay through PostHog. Automatic
                  click capture is disabled, form inputs and chat message content are masked or
                  excluded from session recordings, and URL query strings and fragments are stripped.
                  We do not intentionally send chat text, answers, translations, uploaded document
                  contents, source passages, or form inputs as analytics events.
                </p>
              </div>
            </div>
          </section>

          {/* How We Use Your Information */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              How We Use Your Information
            </h2>
            <ul className="list-disc space-y-1.5 pl-6 bigtext:pl-[20px] marker:text-muted">
              <li>Provide and improve our Chamorro language learning services</li>
              <li>Personalize your learning experience based on your skill level</li>
              <li>Save and sync your progress across devices</li>
              <li>Process subscription payments (if applicable)</li>
              <li>Send important updates about the service</li>
              <li>Analyze usage patterns to improve the app</li>
            </ul>
          </section>

          {/* AI Chat & Conversations */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              AI Chat & Conversations
            </h2>
            <p>
              Your prompts, relevant conversation context, and uploaded content are sent to the AI
              provider needed to answer your request. Conversations are stored so you can revisit
              them and continue learning. We do not use private family conversations to train a
              public model or add them to the Chamorro knowledge base. You can remove conversations
              from your account, and you may request permanent account-data deletion.
            </p>
          </section>

          {/* Data Security */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Data Security
            </h2>
            <p>
              We use industry-standard security measures to protect your data, including:
            </p>
            <ul className="list-disc space-y-1.5 pl-6 bigtext:pl-[20px] marker:text-muted mt-2">
              <li>Encrypted data transmission (HTTPS)</li>
              <li>Secure authentication via Clerk</li>
              <li>Protected database with encryption at rest</li>
              <li>Regular security updates and monitoring</li>
            </ul>
          </section>

          {/* Third-Party Services */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Third-Party Services
            </h2>
            <p className="mb-3">
              We use the following third-party services:
            </p>
            <ul className="list-disc space-y-1.5 pl-6 bigtext:pl-[20px] marker:text-muted">
              <li><strong>Clerk</strong> - Authentication and user management</li>
              <li><strong>OpenRouter and selected model providers</strong> - AI-powered chat responses</li>
              <li><strong>OpenAI</strong> - Search embeddings and selected AI processing</li>
              <li><strong>ElevenLabs</strong> - Text-to-speech when that feature is used</li>
              <li><strong>Brave Search</strong> - Web-search grounding when that feature is used</li>
              <li><strong>Stripe</strong> - Payment processing (for premium subscriptions)</li>
              <li><strong>AWS S3</strong> - File storage (for uploaded images/<wbr />documents)</li>
              <li><strong>Neon</strong> - Application database hosting</li>
              <li><strong>Render and Netlify</strong> - Backend and website hosting</li>
              <li><strong>PostHog</strong> - Limited product analytics and privacy-masked session replay (inputs and chat messages masked/<wbr />excluded)</li>
              <li><strong>Sentry</strong> - Error and reliability monitoring</li>
            </ul>
          </section>

          {/* Your Rights */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Your Rights
            </h2>
            <p>
              You have the right to:
            </p>
            <ul className="list-disc space-y-1.5 pl-6 bigtext:pl-[20px] marker:text-muted mt-2">
              <li>Access your personal data</li>
              <li>Request deletion of your account and data</li>
              <li>Request a copy of your learning data</li>
              <li>Opt out of non-essential communications</li>
            </ul>
            <p className="mt-3">
              We keep account and learning data while your account is active or as needed to operate
              the service, meet security obligations, and honor deletion requests. Contact us if you
              want a copy of your data or permanent deletion. Some limited records may remain briefly
              in encrypted backups before normal backup expiration.
            </p>
          </section>

          {/* Children's Privacy */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Children's Privacy
            </h2>
            <p>
              HåfaGPT is designed for families, but a parent or guardian should create and supervise
              accounts used by children under 13. Children should not upload documents containing
              sensitive personal information. We do not knowingly collect personal information from
              a child under 13 without verifiable parental consent. If you believe this has happened,
              contact us so we can investigate and delete it.
            </p>
          </section>

          {/* Contact Us */}
          <section className="mb-10">
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Contact Us
            </h2>
            <p>
              If you have any questions about this Privacy Policy or your data, please contact us at:
            </p>
            <a 
              href="mailto:support@shimizu-technology.com"
              className="text-link [overflow-wrap:anywhere]"
            >
              support@shimizu-technology.com
            </a>
          </section>

          {/* Changes */}
          <section>
            <h2 className="mb-2 text-2xl font-bold leading-tight tracking-tight">
              Changes to This Policy
            </h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify you of any 
              significant changes by posting a notice in the app or sending you an email.
            </p>
          </section>

        </article>
    </PublicPage>
  );
}
