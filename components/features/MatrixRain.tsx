'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { unlockAchievement } from '@/lib/achievements';
import { visualRandom, visualRandomInt } from '@/lib/utils/visual-random';

export function MatrixRain() {
  const t = useTranslations('MatrixRain');
  const [isActive, setIsActive] = useState(false);
  const typedKeysRef = useRef<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Function to deactivate matrix mode after timeout
  const deactivateMatrix = useCallback(() => {
    setIsActive(false);
  }, []);

  // Detectar "matrix" escrito
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      typedKeysRef.current = [...typedKeysRef.current, e.key].slice(-6);
      const typed = typedKeysRef.current.join('').toLowerCase();

      if (typed === 'matrix') {
        // 15s de movimiento full-screen: nunca activarlo bajo reduced-motion
        // (el media query CSS no puede frenar un loop JS de canvas).
        if (globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          typedKeysRef.current = [];
          return;
        }
        setIsActive(true);
        unlockAchievement('matrix_fan');
        setTimeout(deactivateMatrix, 15000); // 15 segundos
        typedKeysRef.current = [];
      }
    };

    globalThis.addEventListener('keydown', handleKeyPress);
    return () => globalThis.removeEventListener('keydown', handleKeyPress);
  }, [deactivateMatrix]);

  // Escape corta el efecto sin esperar los 15 segundos
  useEffect(() => {
    if (!isActive) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') deactivateMatrix();
    };
    globalThis.addEventListener('keydown', handleEscape);
    return () => globalThis.removeEventListener('keydown', handleEscape);
  }, [isActive, deactivateMatrix]);

  // Canvas Matrix effect
  useEffect(() => {
    if (!isActive || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = globalThis.innerWidth;
    canvas.height = globalThis.innerHeight;

    const fontSize = 14;
    const columns = canvas.width / fontSize;
    const drops: number[] = new Array(Math.floor(columns)).fill(1);

    // Caracteres Matrix
    const matrixChars =
      'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*()';

    const draw = () => {
      // Fade effect
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#0f0'; // Verde Matrix
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const char = matrixChars[visualRandomInt(matrixChars.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;

        ctx.fillText(char, x, y);

        // Reset drop randomly
        if (y > canvas.height && visualRandom() > 0.975) {
          drops[i] = 0;
        }

        drops[i]++;
      }
    };

    const interval = setInterval(draw, 33); // ~30 FPS

    return () => clearInterval(interval);
  }, [isActive]);

  if (!isActive) return null;

  return (
    <>
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-[9997] pointer-events-none"
        style={{ mixBlendMode: 'screen' }}
      />

      {/* Mensaje overlay */}
      <section
        aria-label={t('overlayAria')}
        className="fixed inset-0 z-[9998] flex items-center justify-center pointer-events-none"
      >
        <div className="pointer-events-auto bg-black/85 backdrop-blur-sm px-8 py-6 rounded-lg border-2 border-green-500 shadow-[0_0_30px_rgba(0,255,0,0.3)]">
          <div className="text-green-400 font-mono text-center">
            <div className="text-4xl font-bold mb-2 animate-pulse">MATRIX MODE</div>
            <div className="text-sm">Wake up, Neo...</div>
            <div className="text-xs mt-2 text-green-300">{t('hint')}</div>
            <button
              type="button"
              onClick={deactivateMatrix}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md border border-green-400 bg-black px-4 py-2 text-xs font-semibold text-green-300 hover:bg-green-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400"
            >
              {t('stop')}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
