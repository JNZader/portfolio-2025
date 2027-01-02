'use client';

import Cookies from 'js-cookie';
import { BarChart3, Cookie, Settings2, Shield, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { setDefaultGAConsent, updateGAConsent } from '@/lib/analytics/consent';
import { cn } from '@/lib/utils';

const COOKIE_CONSENT_KEY = 'cookie-consent';
const COOKIE_CONSENT_VERSION = '1.0';

interface CookiePreferences {
  essential: boolean; // Always true
  analytics: boolean;
  version: string;
}

interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

function ToggleSwitch({ id, checked, onChange, disabled }: Readonly<ToggleSwitchProps>) {
  // Hit area de 44x44 (size-11) alrededor del track visual de 40x24 sobre <input type="checkbox" role="switch"> nativo.
  return (
    <span className="relative inline-flex size-11 shrink-0 items-center justify-center">
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(e) => !disabled && onChange(e.target.checked)}
        className={cn(
          'peer absolute inset-0 size-11 cursor-pointer appearance-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
          disabled && 'cursor-not-allowed opacity-60'
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none relative inline-flex h-6 w-10 items-center rounded-full border-2 transition-colors duration-200 ease-in-out peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2',
          checked ? 'border-primary bg-primary' : 'border-border bg-muted-foreground'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-lg ring-0 transition duration-200 ease-in-out',
            checked ? 'translate-x-4 bg-primary-foreground' : 'translate-x-0 bg-background'
          )}
        />
      </span>
    </span>
  );
}

export function CookieConsent() {
  const t = useTranslations('Cookies');
  const locale = useLocale();
  const [show, setShow] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [preferences, setPreferences] = useState<CookiePreferences>({
    essential: true,
    analytics: false,
    version: COOKIE_CONSENT_VERSION,
  });
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDefaultGAConsent();

    const consent = Cookies.get(COOKIE_CONSENT_KEY);

    if (!consent) {
      const timer = setTimeout(() => {
        setShow(true);
        // Trigger animation after mount
        requestAnimationFrame(() => setIsVisible(true));
      }, 1000);
      return () => clearTimeout(timer);
    }

    try {
      const parsed = JSON.parse(consent);
      if (parsed.version === COOKIE_CONSENT_VERSION) {
        updateGAConsent(Boolean(parsed.analytics));
      } else {
        setShow(true);
        requestAnimationFrame(() => setIsVisible(true));
      }
    } catch {
      setShow(true);
      requestAnimationFrame(() => setIsVisible(true));
    }

    return undefined;
  }, []);

  useEffect(() => {
    const handleOpenPreferences = () => {
      const consent = Cookies.get(COOKIE_CONSENT_KEY);
      let analytics = false;
      if (consent) {
        try {
          const parsed = JSON.parse(consent);
          if (parsed.version === COOKIE_CONSENT_VERSION) {
            analytics = Boolean(parsed.analytics);
          }
        } catch {
          analytics = false;
        }
      }
      setPreferences({
        essential: true,
        analytics,
        version: COOKIE_CONSENT_VERSION,
      });
      setShowDetails(true);
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
      setShow(true);
      requestAnimationFrame(() => {
        setIsVisible(true);
        sectionRef.current?.focus();
      });
    };

    globalThis.addEventListener('open-cookie-preferences', handleOpenPreferences);
    return () => globalThis.removeEventListener('open-cookie-preferences', handleOpenPreferences);
  }, []);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, []);

  const hideBanner = () => {
    setIsVisible(false);
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
    }
    hideTimeoutRef.current = setTimeout(() => setShow(false), 300);
  };

  const savePreferences = (prefs: CookiePreferences) => {
    Cookies.set(COOKIE_CONSENT_KEY, JSON.stringify(prefs), { expires: 365 });
    updateGAConsent(prefs.analytics);
    if (typeof globalThis !== 'undefined' && typeof globalThis.dispatchEvent === 'function') {
      globalThis.dispatchEvent(new CustomEvent('cookie-consent-updated', { detail: prefs }));
    }
    hideBanner();
  };

  const handleClose = () => {
    const existing = Cookies.get(COOKIE_CONSENT_KEY);
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        if (parsed.version === COOKIE_CONSENT_VERSION) {
          hideBanner();
          return;
        }
      } catch {
        // Invalid stored cookie; fall through to save essential-only defaults.
      }
    }
    acceptEssential();
  };

  const acceptAll = () => {
    savePreferences({
      essential: true,
      analytics: true,
      version: COOKIE_CONSENT_VERSION,
    });
  };

  const acceptEssential = () => {
    savePreferences({
      essential: true,
      analytics: false,
      version: COOKIE_CONSENT_VERSION,
    });
  };

  const saveCustom = () => {
    savePreferences(preferences);
  };

  if (!show) return null;

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          handleClose();
        }
      }}
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 p-3 transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inset-x-auto sm:left-4 sm:bottom-4 sm:w-[min(30rem,calc(100vw-2rem))] sm:p-0',
        isVisible ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
      )}
      aria-label={t('ariaLabel')}
    >
      <div className="mx-auto max-w-lg sm:max-w-none">
        <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-background/95 backdrop-blur-xl shadow-2xl">
          {/* Decorative gradient */}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

          <div className="max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-5">
            {/* Header */}
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-primary/10 sm:flex">
                  <Cookie className="h-5 w-5 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">{t('title')}</p>
                  <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={t('closeAria')}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Description */}
            <p className="mb-4 text-sm text-muted-foreground">
              {t('body')}{' '}
              <a
                href={locale === 'en' ? '/en/privacy' : '/privacy'}
                className="text-primary hover:text-primary/80 underline underline-offset-2 transition-colors"
              >
                {t('policyLink')}
              </a>
            </p>

            {/* Cookie Options (expanded) */}
            {showDetails && (
              <div className="mb-4 space-y-2">
                {/* Essential */}
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success/10">
                      <Shield className="h-4 w-4 text-success" />
                    </div>
                    <div>
                      <label htmlFor="essential" className="font-medium text-sm text-foreground">
                        {t('essential')}
                      </label>
                      <p className="text-xs text-muted-foreground">{t('essentialState')}</p>
                    </div>
                  </div>
                  <ToggleSwitch
                    id="essential"
                    checked={preferences.essential}
                    onChange={() => {}}
                    disabled
                  />
                </div>

                {/* Analytics */}
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-info/10">
                      <BarChart3 className="h-4 w-4 text-info" />
                    </div>
                    <div>
                      <label htmlFor="analytics" className="font-medium text-sm text-foreground">
                        {t('analytics')}
                      </label>
                      <p className="text-xs text-muted-foreground">{t('analyticsDesc')}</p>
                    </div>
                  </div>
                  <ToggleSwitch
                    id="analytics"
                    checked={preferences.analytics}
                    onChange={(checked) =>
                      setPreferences((prev) => ({ ...prev, analytics: checked }))
                    }
                  />
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="grid gap-2 sm:grid-cols-3">
              {showDetails ? (
                <Button onClick={saveCustom} variant="outline" className="flex-1 rounded-xl">
                  {t('save')}
                </Button>
              ) : (
                <Button
                  onClick={() => setShowDetails(true)}
                  variant="ghost"
                  className="flex-1 rounded-xl text-muted-foreground hover:text-foreground"
                >
                  <Settings2 className="mr-2 h-4 w-4" />
                  {t('customize')}
                </Button>
              )}
              <Button onClick={acceptEssential} variant="outline" className="flex-1 rounded-xl">
                {t('essentialOnly')}
              </Button>
              <Button
                onClick={acceptAll}
                className="flex-1 rounded-xl bg-primary hover:bg-primary/90"
              >
                {t('acceptAll')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
