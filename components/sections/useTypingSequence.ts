import { useEffect, useRef, useState } from 'react';
import type { Step } from './hero-terminal-script';

const KIND_PACE: Record<Step['kind'], number> = {
  cmd: 230,
  created: 55,
  banner: 60,
  blank: 120,
  json: 110,
  cont: 150,
  res: 360,
  good: 320,
  dim: 118,
};

interface ScheduledFrame {
  delay: number;
  done: number;
  typed?: number;
}

function buildTypingSchedule(script: readonly Step[]): ScheduledFrame[] {
  const frames: ScheduledFrame[] = [];
  let delay = 500;
  let firstCmdTyped = false;

  script.forEach((step, idx) => {
    if (step.kind === 'cmd' && !firstCmdTyped) {
      firstCmdTyped = true;
      for (let c = 1; c <= step.text.length; c++) {
        frames.push({ delay, done: idx, typed: c });
        delay += 34;
      }
      delay += 300;
      frames.push({ delay, done: idx + 1, typed: 0 });
      return;
    }

    delay += KIND_PACE[step.kind];
    frames.push({ delay, done: idx + 1 });
  });

  return frames;
}

/**
 * Drives the terminal typing cascade. Returns how many steps are fully revealed
 * (`done`), how many chars of the command at index `done` are typed (`typed`),
 * and the ref for the scrollable body. Pure setTimeout sequencing, no animation
 * library. Honors prefers-reduced-motion via the `reduced` param.
 */
export function useTypingSequence(
  script: Step[],
  reduced: boolean
): {
  done: number;
  typed: number;
  bodyRef: React.RefObject<HTMLDivElement | null>;
} {
  const [done, setDone] = useState(0);
  const [typed, setTyped] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) {
      setDone(script.length);
      setTyped(0);
      return;
    }

    const queued = timers.current;
    for (const frame of buildTypingSchedule(script)) {
      queued.push(
        setTimeout(() => {
          setDone(frame.done);
          if (frame.typed !== undefined) setTyped(frame.typed);
        }, frame.delay)
      );
    }

    return () => {
      for (const timer of queued) clearTimeout(timer);
      timers.current = [];
    };
  }, [reduced, script]);

  // Keep the newest line in view while running.
  // biome-ignore lint/correctness/useExhaustiveDependencies: done/typed are intentional scroll triggers, not read in the body
  useEffect(() => {
    if (reduced) return;
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [done, typed, reduced]);

  return { done, typed, bodyRef };
}
