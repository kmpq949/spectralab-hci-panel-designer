import React, { useMemo, useState } from 'react';
import {
  calculateBiologicalContamination,
  calculateDirectionalSpilloverMatrix,
} from '@/spillover';
import { PlotlyChart } from '@/components/PlotlyChart';
import { MetricTooltip } from '@/components/Tooltip';
import type {
  FluorophoreRecord,
  MicroscopeProfile,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverSeverity,
  SpilloverThresholds,
} from '@/types';

interface SpilloverAnalyzerViewProps {
  markers: PanelMarker[];
  fluorophores: FluorophoreRecord[];
  profile: MicroscopeProfile;
  engineOptions: SpectralEngineOptions;
  onChangeEngineOptions: (opts: SpectralEngineOptions) => void;
  thresholds: SpilloverThresholds;
  onChangeThresholds: (t: SpilloverThresholds) => void;
  darkMode: boolean;
}

type MatrixMode = 'spillover' | 'excitation' | 'emission' | 'signal';

const SEV_BG: Record<SpilloverSeverity, string> = {
  low: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  review: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  moderate: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  high: 'bg-orange-100 text-orange-900 dark:bg-orange-900/50 dark:text-orange-200 font-semibold',
  'very-high': 'bg-red-100 text-red-900 dark:bg-red-900/60 dark:text-red-200 font-bold',
  undefined: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 italic',
};

export const SpilloverAnalyzerView: React.FC<SpilloverAnalyzerViewProps> = ({
  markers,
  fluorophores,
  profile,
  engineOptions,
  onChangeEngineOptions,
  thresholds,
  onChangeThresholds,
  darkMode,
}) => {
  const [matrixMode, setMatrixMode] = useState<MatrixMode>('spillover');
  const [bioScenario, setBioScenario] = useState<'marker-abundance' | 'low' | 'medium' | 'high'>(
    'marker-abundance',
  );
  const [selectedRound, setSelectedRound] = useState<number>(1);

  const flMap = useMemo(() => new Map(fluorophores.map((f) => [f.id, f])), [fluorophores]);

  const availableRounds = useMemo(() => {
    const set = new Set(markers.map((m) => m.imagingRound || 1));
    return Array.from(set).sort((a, b) => a - b);
  }, [markers]);

  const roundMarkers = useMemo(
    () => markers.filter((m) => (m.imagingRound || 1) === selectedRound),
    [markers, selectedRound],
  );

  const matrix = useMemo(() => {
    const inputs = roundMarkers
      .filter((m) => m.fluorophoreId && m.assignedChannelId)
      .map((m) => {
        const fl = flMap.get(m.fluorophoreId!);
        if (!fl) return null;
        return {
          fluorophore: fl,
          stateId: m.fluorophoreStateId,
          primaryChannelId: m.assignedChannelId!,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return calculateDirectionalSpilloverMatrix(inputs, profile, engineOptions, thresholds);
  }, [roundMarkers, flMap, profile, engineOptions, thresholds]);

  const contamination = useMemo(
    () => calculateBiologicalContamination(roundMarkers, flMap, profile, engineOptions, bioScenario),
    [roundMarkers, flMap, profile, engineOptions, bioScenario],
  );

  const heatmapData = useMemo((): Plotly.Data[] => {
    if (matrix.rows.length === 0 || matrix.channels.length === 0) return [];
    const xLabels = matrix.channels.map((c) => c.name);
    const yLabels = matrix.rows.map((r) => `${r.fluorophoreName} (${r.primaryChannelName})`);
    const zVals = matrix.rows.map((r) =>
      r.cells.map((c) => {
        if (matrixMode === 'spillover') {
          return c.spilloverPercent === null ? 0 : Math.min(120, c.spilloverPercent);
        }
        if (matrixMode === 'excitation') return Math.round(c.excitationEfficiency * 1000) / 10;
        if (matrixMode === 'emission') return Math.round(c.emissionCollectionEfficiency * 1000) / 10;
        return Math.round(c.predictedSignal * 1000) / 1000;
      }),
    );
    const textVals = matrix.rows.map((r) =>
      r.cells.map((c) => {
        if (matrixMode === 'spillover') {
          return c.spilloverPercent === null ? 'UNDEF' : `${c.spilloverPercent.toFixed(1)}%`;
        }
        if (matrixMode === 'excitation') return `${(c.excitationEfficiency * 100).toFixed(1)}%`;
        if (matrixMode === 'emission') return `${(c.emissionCollectionEfficiency * 100).toFixed(1)}%`;
        return c.predictedSignal.toFixed(2);
      }),
    );

    return [
      {
        type: 'heatmap',
        x: xLabels,
        y: yLabels,
        z: zVals,
        text: textVals as unknown as string[],
        texttemplate: '%{text}',
        colorscale:
          matrixMode === 'spillover'
            ? [
                [0, '#ecfdf5'],
                [0.05, '#bae6fd'],
                [0.15, '#fde68a'],
                [0.35, '#fb923c'],
                [1.0, '#dc2626'],
              ]
            : 'Blues',
        hovertemplate: 'Donor: %{y}<br>Channel: %{x}<br>Value: %{text}<extra></extra>',
      },
    ];
  }, [matrix, matrixMode]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Directional Spillover &amp; Biological Contamination Analyzer
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Row-normalized directional spillover: <code>100 × Signal(i, j) / Signal(i, primary)</code>. Values &gt;100% are preserved unclipped; zero-signal primaries are flagged undefined.
          </p>
        </div>
        {availableRounds.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold">Imaging Round:</span>
            {availableRounds.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRound(r)}
                className={`px-2.5 py-1 rounded-lg border ${
                  selectedRound === r
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                Round {r}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Controls: Matrix Mode, Calculation Assumptions, Planning Thresholds */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-500 mr-1">Matrix View:</span>
            {(
              [
                ['spillover', 'Directional Spillover (%)'],
                ['excitation', 'Excitation Efficiency (%)'],
                ['emission', 'Emission Collection (%)'],
                ['signal', 'Predicted Relative Signal'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMatrixMode(m)}
                className={`px-2.5 py-1 rounded-lg border font-medium ${
                  matrixMode === m
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={engineOptions.enableSimultaneousGroups}
                onChange={(e) =>
                  onChangeEngineOptions({
                    ...engineOptions,
                    enableSimultaneousGroups: e.target.checked,
                  })
                }
              />
              <span>Simultaneous Excitation Groups</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={engineOptions.useMolecularBrightness}
                onChange={(e) =>
                  onChangeEngineOptions({
                    ...engineOptions,
                    useMolecularBrightness: e.target.checked,
                  })
                }
              />
              <span>Molecular Brightness Scaling</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={engineOptions.useAcquisitionScaling}
                onChange={(e) =>
                  onChangeEngineOptions({
                    ...engineOptions,
                    useAcquisitionScaling: e.target.checked,
                  })
                }
              />
              <span>Exposure &amp; Gain Scaling</span>
            </label>
          </div>
        </div>

        {/* Configurable Planning Thresholds */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-500">
            <MetricTooltip
              label="Planning Thresholds (%):"
              content="User-configurable planning categories (not universal scientific standards). Acceptable spillover depends on target abundance ratio and quantitative colocalization goals."
            />
          </span>
          {(
            [
              ['lowMax', 'Low <'],
              ['reviewMax', 'Review <'],
              ['moderateMax', 'Moderate <'],
              ['highMax', 'High <'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1 font-mono">
              <span className="text-slate-500">{label}</span>
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={thresholds[key]}
                onChange={(e) =>
                  onChangeThresholds({
                    ...thresholds,
                    [key]: Math.max(0.1, Number(e.target.value)),
                  })
                }
                className="w-14 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5"
              />
              <span>%</span>
            </label>
          ))}
        </div>
      </div>

      {/* Heatmap + Numeric Matrix */}
      {matrix.rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          Assign fluorophores and channels in the Panel Designer to compute the directional spillover matrix.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <PlotlyChart
              darkMode={darkMode}
              height={Math.max(280, 120 + matrix.rows.length * 42)}
              data={heatmapData}
              layout={{
                title: {
                  text:
                    matrixMode === 'spillover'
                      ? 'Directional Spectral Spillover Heatmap (% of Primary Channel)'
                      : matrixMode === 'excitation'
                        ? 'Excitation Coupling Efficiency Heatmap (%)'
                        : matrixMode === 'emission'
                          ? 'Emission Collection Efficiency Heatmap (%)'
                          : 'Predicted Relative Signal Heatmap (Relative Units)',
                  font: { size: 13 },
                },
                margin: { l: 190, r: 24, t: 40, b: 48 },
                yaxis: { autorange: 'reversed' },
              }}
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Numeric Matrix (Exact Values, Unclipped)</h3>
              <span className="text-[11px] text-slate-500">
                Hover any cell for physical cause explanation
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">Donor Fluorophore</th>
                    <th className="px-3 py-2">Primary Ch.</th>
                    {matrix.channels.map((ch) => (
                      <th key={ch.id} className="px-3 py-2 text-right">
                        {ch.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {matrix.rows.map((row) => (
                    <tr key={`${row.fluorophoreId}-${row.primaryChannelId}`}>
                      <td className="px-3 py-2 font-semibold">{row.fluorophoreName}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                        {row.primaryChannelName}
                      </td>
                      {row.cells.map((cell) => {
                        const valText =
                          matrixMode === 'spillover'
                            ? cell.spilloverPercent === null
                              ? 'UNDEFINED'
                              : `${cell.spilloverPercent.toFixed(1)}%`
                            : matrixMode === 'excitation'
                              ? `${(cell.excitationEfficiency * 100).toFixed(1)}%`
                              : matrixMode === 'emission'
                                ? `${(cell.emissionCollectionEfficiency * 100).toFixed(1)}%`
                                : cell.predictedSignal.toFixed(3);
                        return (
                          <td
                            key={cell.receiverChannelId}
                            title={cell.explanation}
                            className={`px-3 py-2 font-mono text-right ${
                              cell.isPrimary
                                ? 'bg-brand-100/80 dark:bg-brand-900/50 font-bold text-brand-900 dark:text-brand-100'
                                : matrixMode === 'spillover'
                                  ? SEV_BG[cell.severity]
                                  : ''
                            }`}
                          >
                            {valText}
                            {matrixMode === 'spillover' && cell.exceeds100Percent && (
                              <span className="ml-1 text-[10px] text-red-700 dark:text-red-300">
                                (&gt;100%!)
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Spillover Conflict Explanations */}
          {matrix.conflicts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold">Physical Cause Explanations ({matrix.conflicts.length} Flagged Interactions)</h3>
              <div className="space-y-1.5 text-xs">
                {matrix.conflicts.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 flex flex-wrap justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold">
                        {c.donorName} → {c.receiverChannelName}
                      </span>{' '}
                      <span className="font-mono text-red-600 dark:text-red-400">
                        ({c.spilloverPercent === null ? 'UNDEFINED' : `${c.spilloverPercent.toFixed(1)}%`})
                      </span>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{c.cause}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Biological Contamination Model */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  Biological Contamination &amp; Signal-to-Background Model (Predicted Estimate)
                </h3>
                <p className="text-xs text-slate-500">
                  Combines directional spillover with relative target abundance, staining efficiency, DOL, and autofluorescence. Not a measured experimental assay value.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Scenario:</span>
                {(
                  [
                    ['marker-abundance', 'Configured Abundance'],
                    ['low', 'Uniform Low'],
                    ['medium', 'Uniform Medium'],
                    ['high', 'Uniform High'],
                  ] as const
                ).map(([sc, label]) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setBioScenario(sc)}
                    className={`px-2 py-1 rounded border ${
                      bioScenario === sc
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">Receiver Target</th>
                    <th className="px-3 py-2">Channel</th>
                    <th className="px-3 py-2 text-right">Intended Signal (Rel.)</th>
                    <th className="px-3 py-2 text-right">Total Contamination</th>
                    <th className="px-3 py-2 text-right">Contam. % of Target</th>
                    <th className="px-3 py-2 text-right">Est. S/B</th>
                    <th className="px-3 py-2">False-Positive Risk</th>
                    <th className="px-3 py-2">Colocalization Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {contamination.map((row) => (
                    <tr key={row.markerId}>
                      <td className="px-3 py-2 font-semibold">{row.targetProtein}</td>
                      <td className="px-3 py-2 font-mono">{row.channelName}</td>
                      <td className="px-3 py-2 font-mono text-right">{row.intendedSignal.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono text-right">
                        {row.totalContaminationSignal.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 font-mono text-right font-semibold">
                        {row.totalContaminationPercent !== null
                          ? `${row.totalContaminationPercent.toFixed(1)}%`
                          : 'UNDEFINED'}
                      </td>
                      <td className="px-3 py-2 font-mono text-right">
                        {row.expectedSignalToBackground !== null
                          ? row.expectedSignalToBackground.toFixed(2)
                          : 'N/A'}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            row.falsePositiveRisk === 'critical'
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                              : row.falsePositiveRisk === 'high'
                                ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200'
                                : row.falsePositiveRisk === 'moderate'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}
                        >
                          {row.falsePositiveRisk}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-400">
                        {row.colocalizationWarning || 'Low predicted distortion'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
