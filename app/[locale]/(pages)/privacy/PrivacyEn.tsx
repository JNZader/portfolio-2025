import { Link } from '@/i18n/navigation';
import { email } from './email';

export function PrivacyEn() {
  return (
    <>
      <p className="lead">
        Last updated: <time dateTime="2027-01-02">January 2027</time>
      </p>
      <hr />

      <h2>1. Introduction</h2>
      <p>
        This privacy policy explains how Javier Norberto Zader ("I", "me", "this site") collects,
        uses and protects your personal information when you use this website.
      </p>
      <p>
        I'm committed to protecting your privacy and complying with Argentina's Personal Data
        Protection Law 25.326, as well as the European Union's General Data Protection Regulation
        (GDPR) for EU visitors.
      </p>

      <h2>2. Information I Collect</h2>
      <h3>2.1 Information You Provide Directly</h3>
      <ul>
        <li>
          <strong>Newsletter:</strong> Email, confirmation status, consent history, and subscription
          preferences
        </li>
        <li>
          <strong>Contact Form:</strong> Name, email, and message (delivered by email; not persisted
          in an application database)
        </li>
        <li>
          <strong>Q&amp;A Chat (server mode):</strong> The question submitted to answer about
          published projects and education (opt-in local mode runs inference in your browser without
          sending queries to the server)
        </li>
      </ul>
      <h3>2.2 Information Collected Automatically</h3>
      <ul>
        <li>
          <strong>Cookies:</strong> Consent preferences (<code>cookie-consent</code> cookie) and
          admin session cookies only if you sign in to <code>/admin</code>
        </li>
        <li>
          <strong>Metadata:</strong> IP address (used for rate limiting and security), User-Agent,
          browser, and device
        </li>
        <li>
          <strong>Telemetry &amp; Analytics:</strong> Vercel Web Analytics and Speed Insights
          collect aggregate traffic and performance metrics without advertising cookies; Google
          Analytics 4 (GA4) only loads when enabled in the environment and explicitly allowed in
          your cookie preferences
        </li>
      </ul>

      <h2>3. How I Use Your Information</h2>
      <p>I use your personal information to:</p>
      <ul>
        <li>
          <strong>Newsletter:</strong> Send you emails with content and updates (only with your
          explicit double opt-in consent)
        </li>
        <li>
          <strong>Answer inquiries:</strong> Process and reply to your contact messages or published
          Q&amp;A chat questions
        </li>
        <li>
          <strong>Improve and protect the site:</strong> Monitor errors, enforce rate limiting, and
          analyze performance and usage metrics
        </li>
        <li>
          <strong>Legal compliance:</strong> Meet legal obligations and fulfill data access or
          deletion requests
        </li>
      </ul>

      <h2>4. Legal Basis for Processing</h2>
      <p>I process your information under the following legal bases:</p>
      <h3>4.1 Argentine Law 25.326</h3>
      <ul>
        <li>
          <strong>Consent (Art. 5):</strong> For the newsletter and optional analytics cookies (GA4)
        </li>
        <li>
          <strong>Legitimate interest:</strong> For security, rate limiting, aggregate telemetry
          without advertising cookies, and site stability
        </li>
      </ul>
      <h3>4.2 GDPR (for EU visitors)</h3>
      <ul>
        <li>
          <strong>Consent (Art. 6.1.a):</strong> For the newsletter and optional analytics cookies
          (GA4)
        </li>
        <li>
          <strong>Legitimate interest (Art. 6.1.f):</strong> For security, abuse prevention, error
          monitoring, and aggregate technical metrics
        </li>
      </ul>

      <h2>5. Sharing Information</h2>
      <p>
        <strong>I do NOT sell or rent your personal information.</strong>
      </p>
      <p>Data may be processed by the following service providers depending on the feature used:</p>
      <ul>
        <li>
          <strong>Vercel:</strong> Hosting, edge network, Web Analytics, and Speed Insights
        </li>
        <li>
          <strong>PostgreSQL:</strong> Storage of newsletter subscribers and consent history
        </li>
        <li>
          <strong>Upstash Redis:</strong> Distributed rate limiting and 15-minute single-use GDPR
          confirmation tokens
        </li>
        <li>
          <strong>Resend:</strong> Transactional emails (contact messages, newsletter confirmation,
          and GDPR verification)
        </li>
        <li>
          <strong>Sanity CMS:</strong> Public blog and project content delivery
        </li>
        <li>
          <strong>Google Gemini:</strong> Query processing when using server-side Q&amp;A chat (in
          opt-in local mode, model weights are downloaded from <strong>Hugging Face</strong> and
          inference stays in your browser)
        </li>
        <li>
          <strong>Sentry:</strong> Technical error and trace monitoring (with PII sanitization)
        </li>
        <li>
          <strong>GitHub / Giscus:</strong> Only if you sign in to comment on blog posts or for
          admin OAuth authentication
        </li>
        <li>
          <strong>Google Analytics 4:</strong> Only when enabled in the site config and explicitly
          consented to in cookie preferences
        </li>
        <li>
          <strong>Legal obligations:</strong> If required by law or a court order
        </li>
      </ul>

      <h2>6. Cookies</h2>
      <p>I use the following types of cookies:</p>
      <h3>6.1 Essential Cookies (Required)</h3>
      <ul>
        <li>
          <strong>cookie-consent:</strong> Stores your cookie preferences in your browser (365 days)
        </li>
      </ul>
      <h3>6.2 Analytics Cookies (Optional)</h3>
      <ul>
        <li>
          <strong>Google Analytics 4 (GA4):</strong> Optional and disabled by default. Loaded and
          activated only if enabled in the environment and explicitly accepted in cookie preferences
        </li>
        <li>
          <strong>Vercel Web Analytics / Speed Insights:</strong> Technical traffic and performance
          telemetry without advertising cookies
        </li>
      </ul>
      <h3>6.3 Marketing Cookies</h3>
      <ul>
        <li>I currently do not use marketing or advertising cookies</li>
      </ul>
      <p>
        You can change your cookie preferences at any time via the{' '}
        <strong>Cookie preferences</strong> button in the footer.
      </p>

      <h2>7. Your Rights</h2>
      <div className="bg-primary/10 border border-primary rounded-lg p-6 my-6">
        <h3 className="mt-0">User Rights (Law 25.326 and GDPR)</h3>
        <ul className="mb-0">
          <li>
            <strong>Right of Access:</strong> Request a copy of your data
          </li>
          <li>
            <strong>Right of Rectification:</strong> Correct inaccurate data
          </li>
          <li>
            <strong>Right of Erasure:</strong> Request deletion of your data
          </li>
          <li>
            <strong>Right to Portability:</strong> Receive your data in JSON format
          </li>
          <li>
            <strong>Right to Object:</strong> Object to the processing of your data
          </li>
          <li>
            <strong>Right to Withdraw Consent:</strong> At any time, without affecting the
            lawfulness of prior processing
          </li>
        </ul>
      </div>
      <div className="mb-4">
        To exercise these rights, visit the <Link href="/data-request">data request page</Link> or
        contact {email}
      </div>

      <h2>8. Data Retention</h2>
      <ul>
        <li>
          <strong>Newsletter:</strong> While subscribed and up to 30 days after unsubscribing
          (purged automatically by the daily retention cron when <code>CRON_SECRET</code> is
          configured, or immediately upon GDPR deletion)
        </li>
        <li>
          <strong>Contact form:</strong> Messages are delivered by email via Resend and are not
          stored in the application database
        </li>
        <li>
          <strong>Consent records:</strong> Newsletter consent history (<code>ConsentLog</code>) is
          retained while subscribed and purged 30 days after unsubscribing, or immediately upon
          confirmed GDPR deletion. Cookie banner preferences are stored only in your browser via the{' '}
          <code>cookie-consent</code> cookie (365 days) and are not logged to PostgreSQL
        </li>
      </ul>

      <h2>9. Security</h2>
      <p>I implement the following security measures:</p>
      <ul>
        <li>
          <strong>Encryption:</strong> All communication uses HTTPS/TLS
        </li>
        <li>
          <strong>Secure tokens:</strong> Generated with <code>nanoid</code> (32 characters, SHA-256
          hashed in database for newsletter and 15-minute single-use tokens in Redis for GDPR)
        </li>
        <li>
          <strong>Rate limiting:</strong> Abuse protection (limits per IP and email)
        </li>
        <li>
          <strong>Email verification:</strong> For sensitive operations like subscription, data
          export, and deletion
        </li>
        <li>
          <strong>Sanitization:</strong> Contact, newsletter, and markdown inputs are sanitized
          against XSS
        </li>
      </ul>

      <h2>10. International Transfers</h2>
      <p>
        Your data may be processed on servers outside Argentina by the providers listed in section 5
        (Vercel, PostgreSQL, Upstash, Resend, Sanity, Google, and Sentry), which follow
        international data protection standards.
      </p>
      <p>
        Argentina has "adequacy" status recognized by the European Union, which allows data
        transfers from the EU.
      </p>

      <h2>11. Minors</h2>
      <p>
        This site is not directed at children under 13. I do not knowingly collect information from
        minors. If I discover that I've collected a minor's data, I will delete it immediately.
      </p>

      <h2>12. Changes to This Policy</h2>
      <p>
        I may update this policy occasionally. I'll notify you of significant changes by email (if
        you're subscribed) or via a notice on the site. The current version is always available on
        this page with the last-updated date.
      </p>

      <h2>13. Contact</h2>
      <p>
        For any questions about this policy or to exercise your data protection rights, contact:
      </p>
      <div className="bg-muted rounded-lg p-4 my-4">
        <p className="mb-2">
          <strong>Data Controller:</strong>
        </p>
        <p className="mb-1">Javier Norberto Zader</p>
        <p className="mb-1">Email: {email}</p>
        <p className="mb-1">Location: Córdoba, Argentina</p>
        <p className="mb-0">Response time: 10 business days (per Law 25.326 Art. 14)</p>
      </div>

      <h2>14. Supervisory Authority</h2>
      <p>You have the right to lodge a complaint with the relevant data protection authority:</p>
      <ul>
        <li>
          <strong>Argentina:</strong>{' '}
          <a href="https://www.argentina.gob.ar/aaip" target="_blank" rel="noopener noreferrer">
            Agency for Access to Public Information (AAIP)
          </a>
        </li>
        <li>
          <strong>European Union:</strong> Find your local authority at{' '}
          <a
            href="https://edpb.europa.eu/about-edpb/board/members_en"
            target="_blank"
            rel="noopener noreferrer"
          >
            EDPB
          </a>
        </li>
      </ul>

      <hr />
      <p className="text-sm text-foreground/60">
        <strong>Version:</strong> 1.1 | <strong>Effective date:</strong> January 2027
      </p>
    </>
  );
}
