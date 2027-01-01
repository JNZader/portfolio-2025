export const LOCAL_MODEL_ID = 'onnx-community/LFM3-1.7B-ONNX';

export { STAGED_SMALL_MODEL } from '@/lib/qa/local/small-model';

/** Active weights. The staged small model is recorded and not selected. */
export function activeLocalModelId(): string {
  return LOCAL_MODEL_ID;
}

export const LOCAL_CACHE_NAME = 'transformers-cache';

/** q4f16 weights observed on the Hub (`model_q4f16.onnx_data`, ~1.01 GiB). */
export const LOCAL_DOWNLOAD_LABEL = {
  q4f16: '~1 GB',
  q4: '~1.2 GB',
} as const;

/**
 * Grounded answers are short. Thinking stays off via the chat template.
 * Temperature sits in the low band the model card recommends for this task.
 */
export const LOCAL_GENERATION = {
  maxNewTokens: 320,
  temperature: 0.2,
  topK: 50,
  repetitionPenalty: 1.1,
} as const;

export type LocalDevice = 'webgpu' | 'wasm';
export type LocalDtype = 'q4f16' | 'q4';
