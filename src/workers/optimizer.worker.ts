/// <reference lib="webworker" />

import { optimizeMultiplexPanel, type OptimizerOptions } from '@/panel-optimizer';
import type { FluorophoreRecord, MicroscopeProfile, OptimizedPanelCandidate, PanelMarker } from '@/types';

export interface OptimizerWorkerRequest {
  requestId: string;
  markers: PanelMarker[];
  fluorophores: FluorophoreRecord[];
  profile: MicroscopeProfile;
  options: OptimizerOptions;
}

export interface OptimizerWorkerResponse {
  requestId: string;
  candidates: OptimizedPanelCandidate[];
  elapsedMs: number;
  error?: string;
}

self.onmessage = (event: MessageEvent<OptimizerWorkerRequest>) => {
  const { requestId, markers, fluorophores, profile, options } = event.data;
  const t0 = performance.now();
  try {
    const candidates = optimizeMultiplexPanel(markers, fluorophores, profile, options);
    const elapsedMs = Math.round((performance.now() - t0) * 10) / 10;
    const response: OptimizerWorkerResponse = { requestId, candidates, elapsedMs };
    self.postMessage(response);
  } catch (err) {
    const response: OptimizerWorkerResponse = {
      requestId,
      candidates: [],
      elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
      error: err instanceof Error ? err.message : 'Optimization worker failed',
    };
    self.postMessage(response);
  }
};
