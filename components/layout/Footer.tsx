import { getTranslations } from 'next-intl/server';
import { FaGithub, FaLinkedin } from 'react-icons/fa';
import Container from '@/components/ui/Container';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Link } from '@/i18n/navigation';
import { MAIN_NAVIGATION } from '@/lib/constants/navigation';
import { FooterCookiePreferences } from './FooterCookiePreferences';
import { FooterScrollTop } from './FooterScrollTop';
import JzMark from './JzMark';

export default async function Footer() {
  const currentYear = new Date().getFullYear();
  const t = await getTranslations('Footer');
  const tNav = await getTranslations('Nav');
  const exploreItems = MAIN_NAVIGATION.filter((item) => item.href !== '/contacto');

  return (
    <footer id="footer" tabIndex={-1} className="border-t bg-background print:hidden">
      <Container>
        <div className="py-10">
          <div
            data-footer-grid="primary"
            className="grid grid-cols-1 gap-8 md:grid-cols-[1.5fr_1fr_1fr]"
          >
            {/* Brand Column */}
            <div data-footer-column="brand" className="min-w-0 space-y-3">
              <Link href="/" className="group inline-flex min-h-11 items-center gap-1">
                <JzMark className="text-2xl" />
                <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                  dev
                </span>
              </Link>
              <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{t('brand')}</p>
            </div>

            {/* Explore Column */}
            <nav
              data-footer-column="navigation"
              className="min-w-0 space-y-2.5"
              aria-label={t('navAria')}
            >
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('navHeading')}
              </p>
              <ul className="space-y-1 sm:space-y-0.5">
                {exploreItems.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                    >
                      {tNav(item.key)}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/cv"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                  >
                    {t('cvLink')}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/newsletter"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                  >
                    {t('newsletterLink')}
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Connect Column */}
            <div data-footer-column="connect" className="min-w-0 space-y-2.5">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('connectHeading')}
              </p>
              <ul className="space-y-1 sm:space-y-0.5">
                <li>
                  <Link
                    href="/contacto"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                  >
                    {t('contactLink')}
                  </Link>
                </li>
                <li>
                  <ExternalLink
                    href="https://github.com/JNZader"
                    trackLabel="GitHub"
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                    aria-label={t('githubAria')}
                  >
                    <FaGithub className="size-4 shrink-0" aria-hidden="true" />
                    <span>GitHub</span>
                  </ExternalLink>
                </li>
                <li>
                  <ExternalLink
                    href="https://www.linkedin.com/in/jnzader/"
                    trackLabel="LinkedIn"
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-8"
                    aria-label={t('linkedinAria')}
                  >
                    <FaLinkedin className="size-4 shrink-0" aria-hidden="true" />
                    <span>LinkedIn</span>
                  </ExternalLink>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Bar — clears floating Q&A pill on mobile (pb-24) and desktop (sm:pr-40) */}
        <div className="border-t border-border/70 py-5 pb-24 sm:pb-5 sm:pr-40">
          <div
            data-footer-bottom-bar
            className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div data-footer-bottom-group="copyright" className="text-xs text-muted-foreground">
              © {currentYear} Javier Zader · {t('location')}
            </div>

            <div
              data-footer-bottom-group="legal"
              className="flex flex-wrap items-center gap-x-4 gap-y-2"
            >
              <Link
                href="/privacy"
                className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline sm:min-h-8"
              >
                {t('privacy')}
              </Link>
              <Link
                href="/data-request"
                className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline sm:min-h-8"
              >
                {t('gdpr')}
              </Link>
              <FooterCookiePreferences label={t('cookiePreferences')} />
              <FooterScrollTop label={t('backToTop')} />
            </div>
          </div>
        </div>
      </Container>
    </footer>
  );
}
