import type { LocalDevice, LocalDtype } from '@/lib/qa/local/model';

export type LocalPhase = 'off' | 'probing' | 'confirm' | 'loading' | 'ready';

export interface LocalSession {
  phase: LocalPhase;
  progress: number;
  degraded: boolean;
  unsupported: boolean;
  cached: boolean;
  device: LocalDevice | null;
  dtype: LocalDtype | null;
  downloadLabel: string | null;
}

export const INITIAL_LOCAL_SESSION: LocalSession = {
  phase: 'off',
  progress: 0,
  degraded: false,
  unsupported: false,
  cached: false,
  device: null,
  dtype: null,
  downloadLabel: null,
};

export type LocalEvent =
  | { type: 'toggle-on' }
  | { type: 'toggle-off' }
  | { type: 'probe-unsupported' }
  | {
      type: 'probe-ready';
      device: LocalDevice;
      dtype: LocalDtype;
      downloadLabel: string;
      cached: boolean;
    }
  | { type: 'confirm' }
  | { type: 'progress'; progress: number }
  | { type: 'ready' }
  | { type: 'load-error' }
  | { type: 'generation-error' };

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress)));
}

function handleProbeReady(
  state: LocalSession,
  event: Extract<LocalEvent, { type: 'probe-ready' }>
): LocalSession {
  if (state.phase !== 'probing') return state;
  return {
    ...INITIAL_LOCAL_SESSION,
    phase: event.cached ? 'loading' : 'confirm',
    device: event.device,
    dtype: event.dtype,
    downloadLabel: event.downloadLabel,
    cached: event.cached,
  };
}

function handleConfirm(state: LocalSession): LocalSession {
  if (state.phase !== 'confirm' || !state.device || !state.dtype) return state;
  return { ...state, phase: 'loading', progress: 0 };
}

function handleLoadError(state: LocalSession): LocalSession {
  const recoverable = state.phase === 'loading' || state.phase === 'probing';
  return recoverable ? { ...INITIAL_LOCAL_SESSION, degraded: true } : state;
}

export function reduceLocalSession(state: LocalSession, event: LocalEvent): LocalSession {
  switch (event.type) {
    case 'toggle-on':
      return state.phase === 'off' ? { ...INITIAL_LOCAL_SESSION, phase: 'probing' } : state;
    case 'toggle-off':
      return { ...INITIAL_LOCAL_SESSION };
    case 'probe-unsupported':
      return state.phase === 'probing' ? { ...INITIAL_LOCAL_SESSION, unsupported: true } : state;
    case 'probe-ready':
      return handleProbeReady(state, event);
    case 'confirm':
      return handleConfirm(state);
    case 'progress':
      return state.phase === 'loading'
        ? { ...state, progress: Math.max(state.progress, clampProgress(event.progress)) }
        : state;
    case 'ready':
      return state.phase === 'loading'
        ? { ...state, phase: 'ready', progress: 100, degraded: false }
        : state;
    case 'load-error':
      return handleLoadError(state);
    case 'generation-error':
      return state.phase === 'ready' ? { ...INITIAL_LOCAL_SESSION, degraded: true } : state;
    default:
      return state;
  }
}

export function isLocalSwitchOn(state: LocalSession): boolean {
  return state.phase !== 'off';
}

export function shouldAnswerLocally(state: LocalSession): boolean {
  return state.phase === 'ready';
}

export function localNotice(state: LocalSession): 'fallback' | 'unsupported' | null {
  if (state.unsupported) return 'unsupported';
  if (state.degraded) return 'fallback';
  return null;
}
