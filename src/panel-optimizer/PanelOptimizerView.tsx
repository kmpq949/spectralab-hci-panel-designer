import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Play, Sparkles } from 'lucide-react';
import {
  optimizeMultiplexPanel,
  scorePanelCandidate,
} from '@/panel-optimizer';
import { PlotlyChart } from '@/components/PlotlyChart';
import type {
  AntibodyInventoryItem,
  FluorophoreRecord,
  MicroscopeProfile,
  OptimizationPriority,
  OptimizedPanelCandidate,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverThresholds,
} from '@/types';
import type {
  OptimizerWorkerRequest,
  OptimizerWorkerResponse,
} from '@/workers/optimizer.worker';

interface PanelOptimizerViewProps {
  markers: PanelMarker[];
  fluorophores: FluorophoreRecord[];
  profile: MicroscopeProfile;
  engineOptions: SpectralEngineOptions;
  thresholds: SpilloverThresholds;
  inventory: AntibodyInventoryItem[];
  priority: OptimizationPriority;
  onChangePriority: (p: OptimizationPriority) => void;
  onApplyOptimizedMarkers: (nextMarkers: PanelMarker[]) => void;
  darkMode: boolean;
}

const PRIORITY_OPTIONS: Array<{ id: OptimizationPriority; label: string; desc: string }> = [
  {
    id: 'max-spectral-separation',
    label: 'Maximum Spectral Separation',
    desc: 'Strongly penalizes directional spillover and cross-channel contamination.',
  },
  {
    id: 'max-brightness',
    label: 'Maximum Brightness',
    desc: 'Prioritizes high extinction coefficient × quantum yield and optical coupling.',
  },
  {
    id: 'low-abundance-detection',
    label: 'Low-Abundance Target Detection',
    desc: 'Allocates brightest, cleanest channels to low/very-low abundance biomarkers.',
  },
  {
    id: 'quantitative-colocalization',
    label: 'Quantitative Colocalization',
    desc: 'Minimizes directional bleed-through and same-compartment false positives.',
  },
  {
    id: 'live-cell-compatibility',
    label: 'Live-Cell Compatibility',
    desc: 'Prioritizes live-cell compatible probes and genetically encoded reporters.',
  },
  {
    id: 'max-multiplex-capacity',
    label: 'Maximum Multiplex Capacity',
    desc: 'Balances packing efficiency across enabled channels without conflicts.',
  },
  {
    id: 'lowest-cost',
    label: 'Lowest Cost (Verified Inventory Prices)',
    desc: 'Uses verified user-supplied prices from Laboratory Inventory when present.',
  },
];

export const PanelOptimizerView: React.FC<PanelOptimizerViewProps> = ({
  markers,
  fluorophores,
  profile,
  engineOptions,
  thresholds,
  inventory,
  priority,
  onChangePriority,
  onApplyOptimizedMarkers,
  darkMode,
}) => {
  const [running, setRunning] = useState(false);
  const [candidates, setCandidates] = useState<OptimizedPanelCandidate[]>([]);
  const [selectedRank, setSelectedRank] = useState<number>(1);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [workerUsed, setWorkerUsed] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const flMap = useMemo(() => new Map(fluorophores.map((f) => [f.id, f])), [fluorophores]);
  const chMap = useMemo(() => new Map(profile.channels.map((c) => [c.id, c])), [profile]);

  const originalScore = useMemo(
    () =>
      scorePanelCandidate(
        markers,
        flMap,
        profile,
        priority,
        engineOptions,
        thresholds,
        inventory,
      ),
    [markers, flMap, profile, priority, engineOptions, thresholds, inventory],
  );

  const selectedCandidate =
    candidates.find((c) => c.rank === selectedRank) || candidates[0] || null;

  const runOptimization = () => {
    if (markers.length === 0) return;
    setRunning(true);
    setErrorMsg(null);

    const requestPayload: OptimizerWorkerRequest = {
      requestId: `opt-${Date.now()}`,
      markers,
      fluorophores,
      profile,
      options: {
        priority,
        engineOptions,
        thresholds,
        inventory,
        topK: 5,
        beamWidth: 36,
        candidateDyesPerChannel: 4,
      },
    };

    try {
      if (typeof Worker !== 'undefined') {
        if (workerRef.current) workerRef.current.terminate();
        const worker = new Worker(
          new URL('../workers/optimizer.worker.ts', import.meta.url),
          { type: 'module' },
        );
        workerRef.current = worker;
        worker.onmessage = (ev: MessageEvent<OptimizerWorkerResponse>) => {
          const res = ev.data;
          setRunning(false);
          setWorkerUsed(true);
          setElapsedMs(res.elapsedMs);
          if (res.error) {
            setErrorMsg(res.error);
          } else {
            setCandidates(res.candidates);
            setSelectedRank(1);
          }
          worker.terminate();
          workerRef.current = null;
        };
        worker.onerror = () => {
          // Graceful main-thread fallback if browser restricts module workers
          worker.terminate();
          workerRef.current = null;
          const t0 = performance.now();
          const res = optimizeMultiplexPanel(markers, fluorophores, profile, requestPayload.options);
          setElapsedMs(Math.round((performance.now() - t0) * 10) / 10);
          setWorkerUsed(false);
          setCandidates(res);
          setSelectedRank(1);
          setRunning(false);
        };
        worker.postMessage(requestPayload);
        return;
      }
    } catch {
      // Fall through to synchronous fallback
    }

    const t0 = performance.now();
    const res = optimizeMultiplexPanel(markers, fluorophores, profile, requestPayload.options);
    setElapsedMs(Math.round((performance.now() - t0) * 10) / 10);
    setWorkerUsed(false);
    setCandidates(res);
    setSelectedRank(1);
    setRunning(false);
  };

  const breakdownChartData = useMemo((): Plotly.Data[] => {
    if (!selectedCandidate) return [];
    const labels = [
      'Detection Eff.',
      'Brightness',
      'Signal/Bg',
      'Assay Compat.',
      'Spillover Pen.',
      'Bio Contam Pen.',
      'Conflicts Pen.',
      'Weak Marker Pen.',
    ];
    const orig = originalScore.scoreBreakdown;
    const opt = selectedCandidate.scoreBreakdown;
    return [
      {
        type: 'bar',
        name: 'Original Panel',
        x: labels,
        y: [
          orig.detectionEfficiency,
          orig.predictedBrightness,
          orig.signalToBackground,
          orig.assayCompatibilityScore,
          -orig.spilloverPenalty,
          -orig.biologicalContaminationPenalty,
          -orig.channelConflictPenalty,
          -orig.weakMarkerRiskPenalty,
        ],
        marker: { color: '#94a3b8' },
      },
      {
        type: 'bar',
        name: `Candidate #${selectedCandidate.rank}`,
        x: labels,
        y: [
          opt.detectionEfficiency,
          opt.predictedBrightness,
          opt.signalToBackground,
          opt.assayCompatibilityScore,
          -opt.spilloverPenalty,
          -opt.biologicalContaminationPenalty,
          -opt.channelConflictPenalty,
          -opt.weakMarkerRiskPenalty,
        ],
        marker: { color: '#2563eb' },
      },
    ];
  }, [originalScore, selectedCandidate]);

  const lockedCount = markers.filter((m) => m.lockedFluorophore || m.lockedChannel).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Constraint-Based Automatic Panel Optimizer
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Executes combinatorial beam search locally in a Web Worker while strictly honoring {lockedCount} locked marker(s) and enabled optical constraints.
          </p>
        </div>
        <button
          type="button"
          disabled={running || markers.length === 0}
          onClick={runOptimization}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold shadow-sm"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Optimizing in Web Worker...' : 'Run Panel Optimization'}
        </button>
      </div>

      {/* Priority Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Optimization Priority Objective
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {PRIORITY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangePriority(opt.id)}
              className={`text-left rounded-lg border p-2.5 transition ${
                priority === opt.id
                  ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/50'
                  : 'border-slate-200 dark:border-slate-700 hover:border-brand-400'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white">{opt.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Top 5 Candidate Selector */}
      {candidates.length > 0 && selectedCandidate && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-600" />
                <span className="font-bold text-sm">
                  Top {candidates.length} Alternative Panels
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                  <Cpu className="w-3 h-3" />
                  {workerUsed ? 'Web Worker' : 'Local Thread'} · {elapsedMs} ms
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Method: {selectedCandidate.searchMethod} · Global optimum NOT claimed over full dye catalog.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
              {candidates.map((cand) => (
                <button
                  key={cand.rank}
                  type="button"
                  onClick={() => setSelectedRank(cand.rank)}
                  className={`text-left rounded-lg border p-3 text-xs transition ${
                    cand.rank === selectedCandidate.rank
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/50 ring-1 ring-brand-500'
                      : 'border-slate-200 dark:border-slate-700 hover:border-brand-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Rank #{cand.rank}</span>
                    <span className="font-mono font-bold text-brand-700 dark:text-brand-300">
                      {cand.totalScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 space-y-0.5 font-mono">
                    <div>Eff: {(cand.meanCombinedEfficiency * 100).toFixed(1)}%</div>
                    <div>Max Spill: {cand.maxSpilloverPercent.toFixed(1)}%</div>
                    <div>Conflicts: {cand.conflictCount}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Score Breakdown Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <PlotlyChart
                darkMode={darkMode}
                height={320}
                data={breakdownChartData}
                layout={{
                  title: {
                    text: `Score Breakdown: Original (${originalScore.totalScore.toFixed(1)}) vs Candidate #${selectedCandidate.rank} (${selectedCandidate.totalScore.toFixed(1)})`,
                    font: { size: 12 },
                  },
                  barmode: 'group',
                  yaxis: { title: 'Contribution (+Reward / -Penalty)' },
                  legend: { orientation: 'h', y: -0.25 },
                }}
              />
            </div>

            {/* KPI Comparison & Apply */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <h3 className="text-sm font-bold">
                  Original vs Optimized Panel Summary (Candidate #{selectedCandidate.rank})
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Original Composite Score</div>
                    <div className="text-xl font-bold font-mono mt-0.5">
                      {originalScore.totalScore.toFixed(1)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Max Spillover: {originalScore.maxSpilloverPercent.toFixed(1)}% · Conflicts: {originalScore.conflictCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-brand-50 dark:bg-brand-950/50 p-3 border border-brand-200 dark:border-brand-800">
                    <div className="text-brand-700 dark:text-brand-300">Optimized Composite Score</div>
                    <div className="text-xl font-bold font-mono text-brand-700 dark:text-brand-200 mt-0.5">
                      {selectedCandidate.totalScore.toFixed(1)}
                    </div>
                    <div className="text-[11px] text-brand-700 dark:text-brand-300 mt-1">
                      Max Spillover: {selectedCandidate.maxSpilloverPercent.toFixed(1)}% · Conflicts: {selectedCandidate.conflictCount}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {selectedCandidate.summary} Remember to verify actual antibody conjugate availability and run single-stain controls before executing the assay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onApplyOptimizedMarkers(selectedCandidate.markers)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Apply Candidate #{selectedCandidate.rank} to Active Panel
              </button>
            </div>
          </div>

          {/* Side-by-Side Original vs Optimized Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">
                Side-by-Side Marker Assignment Comparison
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">Target</th>
                    <th className="px-3 py-2">Lock</th>
                    <th className="px-3 py-2">Original Fluorophore</th>
                    <th className="px-3 py-2">Original Channel</th>
                    <th className="px-3 py-2">Optimized Fluorophore</th>
                    <th className="px-3 py-2">Optimized Channel</th>
                    <th className="px-3 py-2">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {markers.map((origM) => {
                    const optM =
                      selectedCandidate.markers.find((x) => x.id === origM.id) || origM;
                    const origFl = origM.fluorophoreId ? flMap.get(origM.fluorophoreId)?.name : 'None';
                    const optFl = optM.fluorophoreId ? flMap.get(optM.fluorophoreId)?.name : 'None';
                    const origCh = origM.assignedChannelId ? chMap.get(origM.assignedChannelId)?.name : 'None';
                    const optCh = optM.assignedChannelId ? chMap.get(optM.assignedChannelId)?.name : 'None';
                    const changed =
                      origM.fluorophoreId !== optM.fluorophoreId ||
                      origM.assignedChannelId !== optM.assignedChannelId;
                    return (
                      <tr
                        key={origM.id}
                        className={changed ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''}
                      >
                        <td className="px-3 py-2 font-semibold">{origM.targetProtein}</td>
                        <td className="px-3 py-2 text-[11px]">
                          {origM.lockedFluorophore ? 'Locked' : 'Free'}
                        </td>
                        <td className="px-3 py-2">{origFl}</td>
                        <td className="px-3 py-2 font-mono">{origCh}</td>
                        <td className="px-3 py-2 font-semibold text-brand-700 dark:text-brand-300">
                          {optFl}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-brand-700 dark:text-brand-300">
                          {optCh}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              changed
                                ? 'bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {changed ? 'Updated' : 'Preserved'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
