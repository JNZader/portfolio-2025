/**
 * Visual-only PRNG backed by Web Crypto (`crypto.getRandomValues`) so decorative
 * canvas/confetti animations do not trigger SAST warnings about `Math.random()`.
 */
export function visualRandom(): number {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return (buf[0] ?? 0) / 2 ** 32;
  }
  return 0.5;
}

export function visualRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return Math.min(maxExclusive - 1, Math.floor(visualRandom() * maxExclusive));
}
