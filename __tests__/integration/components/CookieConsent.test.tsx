import { act, fireEvent, render, screen } from '@/__tests__/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock js-cookie: control Cookies.get per test, assert Cookies.set payloads
vi.mock('js-cookie', () => ({
  default: {
    get: vi.fn(),
    set: vi.fn(),
  },
}));

// Mock the GA consent bridge so we can assert the consent LOGIC in isolation
vi.mock('@/lib/analytics/consent', () => ({
  setDefaultGAConsent: vi.fn(),
  updateGAConsent: vi.fn(),
}));

// Import after mocking
import { setDefaultGAConsent, updateGAConsent } from '@/lib/analytics/consent';
import Cookies from 'js-cookie';
import { CookieConsent } from '@/components/gdpr/CookieConsent';

const mockGet = Cookies.get as unknown as ReturnType<typeof vi.fn>;
const mockSet = Cookies.set as unknown as ReturnType<typeof vi.fn>;
const mockSetDefault = setDefaultGAConsent as ReturnType<typeof vi.fn>;
const mockUpdate = updateGAConsent as ReturnType<typeof vi.fn>;

const COOKIE_KEY = 'cookie-consent';
const VERSION = '1.0';

async function revealBanner() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
}

async function flushHide() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
}

function lastCookiePayload() {
  expect(mockSet).toHaveBeenCalled();
  const [key, value, options] = mockSet.mock.calls[mockSet.mock.calls.length - 1];
  return { key, options, prefs: JSON.parse(value as string) };
}

describe('CookieConsent (GDPR)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockGet.mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('shows the banner and sets default GA consent when there is no stored consent', async () => {
    mockGet.mockReturnValue(undefined);

    render(<CookieConsent />);

    expect(mockSetDefault).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();

    await revealBanner();

    const banner = screen.getByRole('region', { name: 'Consentimiento de cookies' });
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveClass('bottom-0');
    expect(banner).not.toHaveClass('top-16');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('does NOT show the banner and applies stored consent when version matches', async () => {
    mockGet.mockReturnValue(
      JSON.stringify({ essential: true, analytics: true, version: VERSION })
    );

    render(<CookieConsent />);

    expect(mockSetDefault).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(true);

    await revealBanner();

    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();
  });

  it('re-shows the banner (migration path) when the stored version differs', async () => {
    mockGet.mockReturnValue(
      JSON.stringify({ essential: true, analytics: true, version: '0.9' })
    );

    render(<CookieConsent />);

    expect(mockUpdate).not.toHaveBeenCalled();

    await revealBanner();

    expect(
      screen.getByRole('region', { name: 'Consentimiento de cookies' })
    ).toBeInTheDocument();
  });

  it('re-shows the banner when the stored consent is malformed JSON', async () => {
    mockGet.mockReturnValue('not-json{');

    render(<CookieConsent />);

    expect(mockUpdate).not.toHaveBeenCalled();

    await revealBanner();

    expect(
      screen.getByRole('region', { name: 'Consentimiento de cookies' })
    ).toBeInTheDocument();
  });

  it('Accept all → persists essential:true, analytics:true and enables GA analytics', async () => {
    render(<CookieConsent />);
    await revealBanner();

    fireEvent.click(screen.getByRole('button', { name: 'Aceptar todas' }));

    const { key, prefs, options } = lastCookiePayload();
    expect(key).toBe(COOKIE_KEY);
    expect(prefs).toEqual({
      essential: true,
      analytics: true,
      version: VERSION,
    });
    expect(options).toMatchObject({ expires: 365 });
    expect(mockUpdate).toHaveBeenCalledWith(true);

    await flushHide();
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();
  });

  it('Essential only → persists analytics:false and disables GA analytics', async () => {
    render(<CookieConsent />);
    await revealBanner();

    fireEvent.click(screen.getByRole('button', { name: 'Solo necesarias' }));

    const { prefs } = lastCookiePayload();
    expect(prefs).toEqual({
      essential: true,
      analytics: false,
      version: VERSION,
    });
    expect(mockUpdate).toHaveBeenCalledWith(false);

    await flushHide();
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();
  });

  it('X close button behaves as "essential only" when no stored consent exists', async () => {
    render(<CookieConsent />);
    await revealBanner();

    fireEvent.click(
      screen.getByRole('button', { name: 'Cerrar y aceptar solo esenciales' })
    );

    const { prefs } = lastCookiePayload();
    expect(prefs).toEqual({ essential: true, analytics: false, version: VERSION });
    expect(mockUpdate).toHaveBeenCalledWith(false);
  });

  it('Customize → shows 2 switches (essential + analytics) and persists custom choice', async () => {
    render(<CookieConsent />);
    await revealBanner();

    expect(screen.queryAllByRole('switch')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Personalizar' }));

    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    const analyticsSwitch = switches[1];
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(analyticsSwitch);
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar preferencias' }));

    const { prefs } = lastCookiePayload();
    expect(prefs).toEqual({
      essential: true,
      analytics: true,
      version: VERSION,
    });
    expect(mockUpdate).toHaveBeenCalledWith(true);
  });

  it('Customize with no changes → Save persists analytics:false (defaults)', async () => {
    render(<CookieConsent />);
    await revealBanner();

    fireEvent.click(screen.getByRole('button', { name: 'Personalizar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar preferencias' }));

    const { prefs } = lastCookiePayload();
    expect(prefs).toEqual({ essential: true, analytics: false, version: VERSION });
    expect(mockUpdate).toHaveBeenCalledWith(false);
  });

  it('reopens with saved analytics preloaded when open-cookie-preferences is dispatched', async () => {
    mockGet.mockReturnValue(
      JSON.stringify({ essential: true, analytics: true, version: VERSION })
    );

    render(<CookieConsent />);
    await revealBanner();
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();

    await act(async () => {
      globalThis.dispatchEvent(new CustomEvent('open-cookie-preferences'));
    });

    const banner = screen.getByRole('region', { name: 'Consentimiento de cookies' });
    expect(banner).toBeInTheDocument();
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    expect(switches[1]).toHaveAttribute('aria-checked', 'true');

    // Dismissing via X when a valid cookie already exists does not overwrite stored preferences
    fireEvent.click(
      screen.getByRole('button', { name: 'Cerrar y aceptar solo esenciales' })
    );
    expect(mockSet).not.toHaveBeenCalled();

    await flushHide();
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();
  });

  it('closes on Escape key without losing saved preferences when reopened', async () => {
    mockGet.mockReturnValue(
      JSON.stringify({ essential: true, analytics: true, version: VERSION })
    );

    render(<CookieConsent />);
    await act(async () => {
      globalThis.dispatchEvent(new CustomEvent('open-cookie-preferences'));
    });

    const banner = screen.getByRole('region', { name: 'Consentimiento de cookies' });
    fireEvent.keyDown(banner, { key: 'Escape' });

    expect(mockSet).not.toHaveBeenCalled();
    await flushHide();
    expect(screen.queryByRole('region', { name: 'Consentimiento de cookies' })).toBeNull();
  });
});
