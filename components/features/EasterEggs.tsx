'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { unlockAchievement } from '@/lib/achievements';
import { visualRandom, visualRandomInt } from '@/lib/utils/visual-random';

// Konami Code: ↑ ↑ ↓ ↓ ← → ← → B A
const konamiCode = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
] as const;

export function EasterEggs() {
  const t = useTranslations('EasterEggs');
  const [konamiActivated, setKonamiActivated] = useState(false);
  const keysRef = useRef<string[]>([]);

  // Confetti animation
  const confetti = useCallback(() => {
    // Client-side-only check: never evaluate matchMedia during SSR render.
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      return;
    }

    const colors = ['#1e40af', '#7c3aed', '#ec4899', '#f59e0b'];
    const confettiCount = 100;

    for (let i = 0; i < confettiCount; i++) {
      const confettiElement = document.createElement('div');
      confettiElement.style.position = 'fixed';
      confettiElement.style.width = '10px';
      confettiElement.style.height = '10px';
      confettiElement.style.backgroundColor = colors[visualRandomInt(colors.length)];
      confettiElement.style.left = `${visualRandom() * globalThis.innerWidth}px`;
      confettiElement.style.top = '-10px';
      confettiElement.style.opacity = '1';
      confettiElement.style.zIndex = '9999';
      confettiElement.style.pointerEvents = 'none';

      document.body.appendChild(confettiElement);

      // Random horizontal movement for better spread
      const randomX = (visualRandom() - 0.5) * 300;
      const randomRotation = visualRandom() * 720;

      const animation = confettiElement.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(${randomX}px, ${globalThis.innerHeight}px) rotate(${randomRotation}deg)`,
            opacity: 0,
          },
        ],
        {
          duration: 2000 + visualRandom() * 1000,
          easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
        }
      );

      animation.onfinish = () => confettiElement.remove();
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (konamiActivated) {
        if (e.key === 'Escape') {
          setKonamiActivated(false);
        }
        return;
      }

      keysRef.current = [...keysRef.current, e.key].slice(-10);

      if (keysRef.current.join(',') === konamiCode.join(',')) {
        setKonamiActivated(true);
        confetti();
        unlockAchievement('konami_master');
      }
    };

    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [confetti, konamiActivated]);

  return (
    <Modal
      isOpen={konamiActivated}
      onClose={() => setKonamiActivated(false)}
      title={t('konamiTitle')}
      description={t('konamiAria')}
      size="sm"
    >
      <div className="text-center">
        <p className="mb-4 text-muted-foreground">{t('konamiBody1')}</p>
        <p className="mb-6 text-sm text-muted-foreground">{t('konamiBody2')}</p>
        <Button type="button" onClick={() => setKonamiActivated(false)}>
          {t('konamiClose')}
        </Button>
      </div>
    </Modal>
  );
}
