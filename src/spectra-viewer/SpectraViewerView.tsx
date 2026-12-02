import React, { useMemo, useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  areaNormalize,
  calculateDyeInChannel,
  evalDetectorQe,
  evalEmissionPathTransmission,
  getChannelEmissionSupport,
  getChannelExcitationSupport,
  getFluorophoreState,
  peakNormalize,
} from '@/spectral-engine';
import {
  downloadPlotlyImage,
  exportPlotlyPdfPrint,
  PlotlyChart,
} from '@/components/PlotlyChart';
import type {
  FluorophoreRecord,
  MicroscopeProfile,
  SpectralEngineOptions,
} from '@/types';

interface SpectraViewerViewProps {
  fluorophores: FluorophoreRecord[];
  selectedFluorophoreIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  profiles: MicroscopeProfile[];
  activeProfile: MicroscopeProfile;
  onSelectProfile: (id: string) => void;
  engineOptions: SpectralEngineOptions;
  darkMode: boolean;
}

type DisplayMode =
  | 'peak-normalized'
  | 'area-normalized'
  | 'excitation-adjusted'
  | 'brightness-adjusted'
  | 'predicted-detector-signal';

const DYE_COLORS = [
  '#2563eb',
  '#16a34a',
  '#ea580c',
  '#dc2626',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#ca8a04',
];

export const SpectraViewerView: React.FC<SpectraViewerViewProps> = ({
  fluorophores,
  selectedFluorophoreIds,
  onChangeSelectedIds,
  profiles,
  activeProfile,
  onSelectProfile,
  engineOptions,
  darkMode,
}) => {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('peak-normalized');
  const [showExcitationCurves, setShowExcitationCurves] = useState(true);
  const [showEmissionCurves, setShowEmissionCurves] = useState(true);
  const [showEmissionBands, setShowEmissionBands] = useState(true);
  const [showExcitationBands, setShowExcitationBands] = useState(true);
  const [showLaserLines, setShowLaserLines] = useState(true);
  const [showDichroics, setShowDichroics] = useState(false);
  const [showDetectorQe, setShowDetectorQe] = useState(false);
  const [wlMin, setWlMin] = useState(320);
  const [wlMax, setWlMax] = useState(840);
  const [searchTerm, setSearchTerm] = useState('');
  const [stateByDye, setStateByDye] = useState<Record<string, string>>({});

  const measuredDyes = useMemo(
    () => fluorophores.filter((f) => f.dataCompleteness !== 'peak-only' && f.states.length > 0),
    [fluorophores],
  );
  const flMap = useMemo(() => new Map(measuredDyes.map((f) => [f.id, f])), [measuredDyes]);

  const selectedDyes = useMemo(
    () =>
      selectedFluorophoreIds
        .map((id) => flMap.get(id))
        .filter((f): f is FluorophoreRecord => Boolean(f)),
    [selectedFluorophoreIds, flMap],
  );

  const toggleDye = (id: string) => {
    if (selectedFluorophoreIds.includes(id)) {
      onChangeSelectedIds(selectedFluorophoreIds.filter((x) => x !== id));
    } else {
      onChangeSelectedIds([...selectedFluorophoreIds, id]);
    }
  };

  const enabledChannels = useMemo(
    () => activeProfile.channels.filter((c) => c.enabled),
    [activeProfile],
  );

  const { traces, shapes, annotations, yAxisTitle } = useMemo(() => {
    const plotTraces: Plotly.Data[] = [];
    const plotShapes: Partial<Plotly.Shape>[] = [];
    const plotAnnotations: Partial<Plotly.Annotation>[] = [];
    let maxY = 1.05;

    // 1. Microscope optical overlays (shaded detection windows, excitation bands, laser lines, dichroics)
    for (const ch of enabledChannels) {
      const emSup = getChannelEmissionSupport(ch);
      const exSup = getChannelExcitationSupport(ch, engineOptions);

      if (showEmissionBands) {
        if (ch.emissionFilterCurve && ch.emissionFilterCurve.length >= 2) {
          plotTraces.push({
            type: 'scatter',
            mode: 'lines',
            name: `${ch.name} Em Filter (Measured)`,
            x: ch.emissionFilterCurve.map((p) => p[0]),
            y: ch.emissionFilterCurve.map((p) => p[1]),
            fill: 'tozeroy',
            fillcolor: `${ch.displayColor}22`,
            line: { color: ch.displayColor, width: 1.2 },
            hovertemplate: `${ch.name} Em Filter: %{x:.1f} nm (T=%{y:.2f})<extra></extra>`,
          });
        } else {
          plotShapes.push({
            type: 'rect',
            xref: 'x',
            yref: 'paper',
            x0: emSup.minNm,
            x1: emSup.maxNm,
            y0: 0,
            y1: 1,
            fillcolor: ch.displayColor,
            opacity: 0.13,
            line: { color: ch.displayColor, width: 1 },
            layer: 'below',
          });
          plotAnnotations.push({
            x: ch.emissionCenterNm,
            y: 1.0,
            xref: 'x',
            yref: 'paper',
            text: `${ch.name}<br>${ch.emissionCenterNm}/${ch.emissionBandwidthNm}`,
            showarrow: false,
            font: { size: 9, color: ch.displayColor },
            yanchor: 'top',
          });
        }
      }

      if (showExcitationBands) {
        if (ch.excitationFilterCurve && ch.excitationFilterCurve.length >= 2) {
          plotTraces.push({
            type: 'scatter',
            mode: 'lines',
            name: `${ch.name} Ex Filter (Measured)`,
            x: ch.excitationFilterCurve.map((p) => p[0]),
            y: ch.excitationFilterCurve.map((p) => p[1]),
            line: { color: ch.displayColor, width: 1, dash: 'dot' },
            hovertemplate: `${ch.name} Ex Filter: %{x:.1f} nm (T=%{y:.2f})<extra></extra>`,
          });
        } else {
          plotShapes.push({
            type: 'rect',
            xref: 'x',
            yref: 'paper',
            x0: exSup.minNm,
            x1: exSup.maxNm,
            y0: 0,
            y1: 0.12,
            fillcolor: ch.displayColor,
            opacity: 0.35,
            line: { color: ch.displayColor, width: 1, dash: 'dot' },
          });
        }
      }

      if (showLaserLines && (ch.laserWavelengthNm !== null || ch.excitationBandwidthNm === null)) {
        const wl = ch.laserWavelengthNm ?? ch.excitationCenterNm;
        plotShapes.push({
          type: 'line',
          xref: 'x',
          yref: 'paper',
          x0: wl,
          x1: wl,
          y0: 0,
          y1: 0.92,
          line: { color: ch.displayColor, width: 1.5, dash: 'dashdot' },
        });
      }

      if (showDichroics) {
        if (ch.dichroicEmissionCurve && ch.dichroicEmissionCurve.length >= 2) {
          plotTraces.push({
            type: 'scatter',
            mode: 'lines',
            name: `${ch.name} Dichroic Em`,
            x: ch.dichroicEmissionCurve.map((p) => p[0]),
            y: ch.dichroicEmissionCurve.map((p) => p[1]),
            line: { color: '#64748b', width: 1, dash: 'longdash' },
          });
        } else {
          const edges = ch.dichroicLabel
            .split('/')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isFinite(n) && n >= 300 && n <= 900);
          for (const edge of edges) {
            plotShapes.push({
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: edge,
              x1: edge,
              y0: 0,
              y1: 0.65,
              line: { color: '#94a3b8', width: 1, dash: 'dot' },
            });
          }
        }
      }

      if (showDetectorQe && ch.detectorQeCurve && ch.detectorQeCurve.length >= 2) {
        plotTraces.push({
          type: 'scatter',
          mode: 'lines',
          name: `${ch.name} Detector QE`,
          x: ch.detectorQeCurve.map((p) => p[0]),
          y: ch.detectorQeCurve.map((p) => p[1]),
          line: { color: '#0f766e', width: 1.5, dash: 'longdashdot' },
        });
      }
    }

    // 2. Fluorophore Excitation (dashed) and Emission (solid) curves
    selectedDyes.forEach((fl, idx) => {
      const color = DYE_COLORS[idx % DYE_COLORS.length];
      const state = getFluorophoreState(fl, stateByDye[fl.id]);
      if (!state) return;

      const exNorm = peakNormalize(state.excitationSpectrum);
      const emPeakNorm = peakNormalize(state.emissionSpectrum);

      // Find best channel for this dye on active microscope for excitation-adjusted & detector-signal modes
      const bestCalc = enabledChannels
        .map((ch) => ({
          ch,
          calc: calculateDyeInChannel(fl, ch, enabledChannels, engineOptions, state.id),
        }))
        .sort((a, b) => b.calc.combinedEfficiency - a.calc.combinedEfficiency)[0];

      const brightnessScale =
        state.molecularBrightness !== null ? state.molecularBrightness : 30;
      const exEffScale = bestCalc ? bestCalc.calc.excitationEfficiency : 1.0;

      if (showExcitationCurves && displayMode !== 'area-normalized' && displayMode !== 'predicted-detector-signal') {
        const yScale = displayMode === 'brightness-adjusted' ? brightnessScale : 1.0;
        const ys = exNorm.map(([, v]) => v * yScale);
        maxY = Math.max(maxY, ...ys);
        plotTraces.push({
          type: 'scatter',
          mode: 'lines',
          name: `${fl.name}${fl.states.length > 1 ? ` [${state.name}]` : ''} (Ex)`,
          x: exNorm.map(([w]) => w),
          y: ys,
          line: { color, width: 1.8, dash: 'dash' },
          hovertemplate: `${fl.name} Ex: %{x:.1f} nm → %{y:.3f}<extra></extra>`,
        });
      }

      if (showEmissionCurves) {
        let emPts = emPeakNorm;
        if (displayMode === 'area-normalized') {
          emPts = areaNormalize(state.emissionSpectrum);
        } else if (displayMode === 'excitation-adjusted') {
          emPts = emPeakNorm.map(([w, v]) => [w, v * exEffScale]);
        } else if (displayMode === 'brightness-adjusted') {
          emPts = emPeakNorm.map(([w, v]) => [w, v * brightnessScale]);
        } else if (displayMode === 'predicted-detector-signal' && bestCalc) {
          emPts = emPeakNorm.map(([w, v]) => {
            const tEm = evalEmissionPathTransmission(bestCalc.ch, w);
            const qe = evalDetectorQe(bestCalc.ch, w);
            return [w, v * exEffScale * brightnessScale * tEm * qe];
          });
        }
        const ys = emPts.map(([, v]) => v);
        maxY = Math.max(maxY, ...ys);
        plotTraces.push({
          type: 'scatter',
          mode: 'lines',
          name: `${fl.name}${fl.states.length > 1 ? ` [${state.name}]` : ''} (Em)`,
          x: emPts.map(([w]) => w),
          y: ys,
          fill: displayMode === 'predicted-detector-signal' ? 'tozeroy' : undefined,
          fillcolor: displayMode === 'predicted-detector-signal' ? `${color}30` : undefined,
          line: { color, width: 2.4 },
          hovertemplate: `${fl.name} Em: %{x:.1f} nm → %{y:.4f}<extra></extra>`,
        });
      }
    });

    const axisLabel: Record<DisplayMode, string> = {
      'peak-normalized': 'Normalized Intensity (Peak = 1.0)',
      'area-normalized': 'Area-Normalized Emission Density (nm⁻¹)',
      'excitation-adjusted': 'Excitation-Adjusted Relative Emission',
      'brightness-adjusted': 'Brightness-Scaled Relative Intensity (ε·Φ / 1000)',
      'predicted-detector-signal': 'Predicted Relative Detector Signal (Best Channel)',
    };

    return {
      traces: plotTraces,
      shapes: plotShapes,
      annotations: plotAnnotations,
      yAxisTitle: axisLabel[displayMode],
      maxY,
    };
  }, [
    enabledChannels,
    selectedDyes,
    stateByDye,
    displayMode,
    showExcitationCurves,
    showEmissionCurves,
    showEmissionBands,
    showExcitationBands,
    showLaserLines,
    showDichroics,
    showDetectorQe,
    engineOptions,
  ]);

  const searchableDyes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return measuredDyes
      .filter((f) => !q || `${f.name} ${f.family}`.toLowerCase().includes(q))
      .slice(0, 40);
  }, [measuredDyes, searchTerm]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Interactive Fluorescence Spectra Viewer
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Excitation curves shown as <strong>dashed lines</strong>, emission curves as <strong>solid lines</strong>, microscope detection bands as <strong>shaded windows</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Switch active microscope profile"
            value={activeProfile.id}
            onChange={(e) => onSelectProfile(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => downloadPlotlyImage(plotRef.current, 'svg', 'spectralab-spectra')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> SVG
          </button>
          <button
            type="button"
            onClick={() => downloadPlotlyImage(plotRef.current, 'png', 'spectralab-spectra')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> PNG
          </button>
          <button
            type="button"
            onClick={() => exportPlotlyPdfPrint(plotRef.current, `SpectraLab — ${activeProfile.name}`)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Printer className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-500 mr-1">Mode:</span>
            {(
              [
                ['peak-normalized', 'Peak-Normalized'],
                ['area-normalized', 'Area-Normalized Em'],
                ['excitation-adjusted', 'Excitation-Adjusted'],
                ['brightness-adjusted', 'Brightness-Adjusted'],
                ['predicted-detector-signal', 'Predicted Detector Signal'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setDisplayMode(m)}
                className={`px-2.5 py-1 rounded-lg border font-medium ${
                  displayMode === m
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 hover:border-brand-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 font-mono">
            <label className="text-slate-500">Range:</label>
            <input
              type="number"
              min={250}
              max={wlMax - 20}
              value={wlMin}
              onChange={(e) => setWlMin(Number(e.target.value))}
              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
            />
            <span>–</span>
            <input
              type="number"
              min={wlMin + 20}
              max={1000}
              value={wlMax}
              onChange={(e) => setWlMax(Number(e.target.value))}
              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
            />
            <span className="text-slate-500">nm</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
          {[
            ['Excitation (dashed)', showExcitationCurves, setShowExcitationCurves],
            ['Emission (solid)', showEmissionCurves, setShowEmissionCurves],
            ['Emission Bands', showEmissionBands, setShowEmissionBands],
            ['Excitation Bands', showExcitationBands, setShowExcitationBands],
            ['Narrow/Laser Lines', showLaserLines, setShowLaserLines],
            ['Dichroic Edges', showDichroics, setShowDichroics],
            ['Detector QE Curves', showDetectorQe, setShowDetectorQe],
          ].map(([label, checked, setter]) => (
            <label key={label as string} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={checked as boolean}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)}
              />
              <span>{label as string}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Main Plotly Spectral Canvas */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <PlotlyChart
          plotRef={plotRef}
          darkMode={darkMode}
          height={460}
          data={traces}
          layout={{
            title: { text: `${activeProfile.name} — Measured Fluorescence Spectra`, font: { size: 13 } },
            xaxis: { title: 'Wavelength (nm)', range: [wlMin, wlMax], dtick: 40 },
            yaxis: { title: yAxisTitle, rangemode: 'tozero' },
            shapes,
            annotations,
            hovermode: 'x unified',
            legend: { orientation: 'h', y: -0.22 },
          }}
        />
      </div>

      {/* Selected Dyes + Multi-State Controls & Quick Library Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              Active Fluorophores on Plot ({selectedDyes.length})
            </h3>
            {selectedDyes.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSelectedIds([])}
                className="text-xs text-slate-500 hover:text-red-600"
              >
                Clear All
              </button>
            )}
          </div>
          {selectedDyes.length === 0 ? (
            <p className="text-xs text-slate-500">
              Select fluorophores from the picker on the right to compare excitation and emission overlays against the active microscope bands.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {selectedDyes.map((fl, idx) => {
                const state = getFluorophoreState(fl, stateByDye[fl.id]);
                return (
                  <div
                    key={fl.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-xs flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: DYE_COLORS[idx % DYE_COLORS.length] }}
                        />
                        {fl.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleDye(fl.id)}
                        className="text-slate-400 hover:text-red-500 text-[11px]"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Ex {state?.exMax ?? '—'} nm · Em {state?.emMax ?? '—'} nm · Brightness{' '}
                      {state?.molecularBrightness != null ? state.molecularBrightness.toFixed(1) : 'N/A'}
                    </div>
                    {fl.states.length > 1 && (
                      <select
                        value={state?.id || ''}
                        onChange={(e) =>
                          setStateByDye((prev) => ({ ...prev, [fl.id]: e.target.value }))
                        }
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                      >
                        {fl.states.map((st) => (
                          <option key={st.id} value={st.id}>
                            State: {st.name} (Ex {st.exMax}/Em {st.emMax})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">Add / Toggle Fluorophores</h3>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter verified spectra..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          />
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {searchableDyes.map((fl) => {
              const active = selectedFluorophoreIds.includes(fl.id);
              return (
                <label
                  key={fl.id}
                  className="flex items-center justify-between py-1.5 px-1 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleDye(fl.id)}
                    />
                    <span className="truncate font-medium">{fl.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 ml-2">
                    {fl.exMax}/{fl.emMax}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
