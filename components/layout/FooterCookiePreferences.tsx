'use client';

interface FooterCookiePreferencesProps {
  label: string;
}

/**
 * Triggers the cookie preferences banner to reopen with details expanded.
 */
export function FooterCookiePreferences({ label }: Readonly<FooterCookiePreferencesProps>) {
  const handleClick = () => {
    if (typeof globalThis !== 'undefined' && typeof globalThis.dispatchEvent === 'function') {
      globalThis.dispatchEvent(new CustomEvent('open-cookie-preferences'));
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
    >
      {label}
    </button>
  );
}
