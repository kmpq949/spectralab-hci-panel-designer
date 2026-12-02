import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, Trash2, Upload } from 'lucide-react';
import {
  buildEmpiricalCalibrationProfile,
  parseCalibrationFile,
} from '@/calibration';
import {
  analyzeMixingMatrixConditioning,
  unmixObservations,
} from '@/unmixing';
import { PlotlyChart } from '@/components/PlotlyChart';
import type { CalibrationProfile, MicroscopeProfile, UnmixingResult } from '@/types';

const SYNTHETIC_HARMONY_DEMO = `[Data]
Well\tControl\tPrimaryChannel\tDAPI\tFITC\tTRITC\tTexas Red\tCy5
A01\tUnstained\tDAPI\t82\t64\t51\t49\t35
A02\tUnstained\tDAPI\t86\t62\t53\t47\t37
B01\tHoechst 33342\tDAPI\t4200\t105\t54\t50\t36
B02\tHoechst 33342\tDAPI\t8300\t148\t56\t51\t37
C01\tAlexa Fluor 488\tFITC\t85\t5100\t240\t75\t37
C02\tAlexa Fluor 488\tFITC\t88\t10100\t430\t100\t38
D01\tAlexa Fluor 568\tTRITC\t84\t72\t4800\t1260\t46
D02\tAlexa Fluor 568\tTRITC\t85\t80\t9600\t2480\t56
E01\tTexas Red\tTexas Red\t84\t66\t860\t5200\t78
E02\tTexas Red\tTexas Red\t85\t68\t1670\t10350\t118
F01\tAlexa Fluor 647\tCy5\t84\t63\t55\t65\t6200
F02\tAlexa Fluor 647\tCy5\t84\t64\t58\t82\t12400`;

interface EmpiricalCalibrationViewProps {
  profile: MicroscopeProfile;
  calibrations: CalibrationProfile[];
  onSaveCalibration: (cal: CalibrationProfile) => void;
  onDeleteCalibration: (id: string) => void;
  darkMode: boolean;
}

export const EmpiricalCalibrationView: React.FC<EmpiricalCalibrationViewProps> = ({
  profile,
  calibrations,
  onSaveCalibration,
  onDeleteCalibration,
  darkMode,
}) => {
  const [rawText, setRawText] = useState('');
  const [sourceFileName, setSourceFileName] = useState('manual-paste.txt');
  const [calName, setCalName] = useState('Single-Stain Calibration Plate');
  const [objective, setObjective] = useState('20x NA 0.8 Air');
  const [exposureSummary, setExposureSummary] = useState('100 ms all channels');
  const [gainSummary, setGainSummary] = useState('1.0x');
  const [plateFormat, setPlateFormat] = useState<'96-well' | '384-well' | 'generic'>('96-well');
  const [activeCalId, setActiveCalId] = useState<string | null>(calibrations[0]?.id || null);

  const activeCal =
    calibrations.find((c) => c.id === activeCalId) || calibrations[0] || null;

  const handleCompute = (inputText = rawText, fileName = sourceFileName) => {
    if (!inputText.trim()) return;
    const parsed = parseCalibrationFile(inputText);
    const cal = buildEmpiricalCalibrationProfile(parsed, {
      name: calName.trim() || 'Empirical Calibration',
      instrumentName: profile.name,
      microscopeProfileId: profile.id,
      objective,
      acquisitionDate: new Date().toISOString().slice(0, 10),
      exposureSummary,
      gainSummary,
      plateFormat,
      sourceFileName: fileName,
    });
    onSaveCalibration(cal);
    setActiveCalId(cal.id);
  };

  const heatmapData = useMemo((): Plotly.Data[] => {
    if (!activeCal) return [];
    return [
      {
        type: 'heatmap',
        x: activeCal.channels,
        y: activeCal.fluorophores,
        z: activeCal.empiricalSpilloverMatrix,
        text: activeCal.empiricalSpilloverMatrix.map((row) =>
          row.map((v) => `${v.toFixed(1)}%`),
        ) as unknown as string[],
        texttemplate: '%{text}',
        colorscale: 'YlOrRd',
      },
    ];
  }, [activeCal]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Empirical Spillover Calibration (Single-Stain Controls)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Import Harmony TXT, IN Carta CSV, or generic single-stain tables with unstained autofluorescence controls. Calibrations are tied to instrument, objective, exposure, and gain.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRawText(SYNTHETIC_HARMONY_DEMO);
            setSourceFileName('synthetic-harmony-96well-demo.txt');
            handleCompute(SYNTHETIC_HARMONY_DEMO, 'synthetic-harmony-96well-demo.txt');
          }}
          className="rounded-lg border border-brand-500 text-brand-700 dark:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950/40 px-3 py-1.5 text-xs font-semibold"
        >
          Load Synthetic Harmony Demo Plate
        </button>
      </div>

      {/* Upload & Metadata Form */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-slate-500 mb-1">Calibration Name</label>
            <input
              type="text"
              value={calName}
              onChange={(e) => setCalName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Objective</label>
            <input
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Exposure Settings</label>
            <input
              type="text"
              value={exposureSummary}
              onChange={(e) => setExposureSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Detector Gain</label>
            <input
              type="text"
              value={gainSummary}
              onChange={(e) => setGainSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Plate Format</label>
            <select
              value={plateFormat}
              onChange={(e) => setPlateFormat(e.target.value as typeof plateFormat)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
            >
              <option value="96-well">96-well</option>
              <option value="384-well">384-well</option>
              <option value="generic">Generic Table</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="text-slate-600 dark:text-slate-300 font-medium">
            Harmony TXT / IN Carta CSV / Fluorescence Intensity Table
          </label>
          <label className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload TXT / CSV File
            <input
              type="file"
              accept=".txt,.csv,.tsv"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const txt = await f.text();
                setRawText(txt);
                setSourceFileName(f.name);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste Harmony [Data] tab-delimited TXT or CSV with Control/Fluorophore column, Unstained rows, and channel intensities..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
        />

        <div className="flex justify-between items-center">
          <span className="text-[11px] text-amber-700 dark:text-amber-400">
            Reminder: Empirical calibrations are invalidated if objective, filter set, exposure, or detector gain change.
          </span>
          <button
            type="button"
            onClick={() => handleCompute()}
            disabled={!rawText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-4 py-1.5 font-semibold"
          >
            <Play className="w-3.5 h-3.5" /> Compute Empirical Spillover
          </button>
        </div>
      </div>

      {/* Saved Calibration Profiles */}
      {calibrations.length > 0 && activeCal && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {calibrations.map((c) => (
              <div key={c.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveCalId(c.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    c.id === activeCal.id
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {c.name} ({c.acquisitionDate})
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCalibration(c.id)}
                  className="text-slate-400 hover:text-red-500 p-1"
                  title="Delete calibration"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {activeCal.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Calibration Quality Diagnostics
              </div>
              <ul className="list-disc pl-5">
                {activeCal.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <PlotlyChart
                darkMode={darkMode}
                height={330}
                data={heatmapData}
                layout={{
                  title: { text: `Empirical Spillover Matrix — ${activeCal.name}`, font: { size: 13 } },
                  margin: { l: 140, r: 20, t: 38, b: 44 },
                  yaxis: { autorange: 'reversed' },
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-3">
              <h3 className="text-sm font-semibold">Calibration Metadata &amp; Unstained Autofluorescence</h3>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div><span className="text-slate-500">Instrument:</span> {activeCal.instrumentName}</div>
                <div><span className="text-slate-500">Objective:</span> {activeCal.objective}</div>
                <div><span className="text-slate-500">Exposure:</span> {activeCal.exposureSummary}</div>
                <div><span className="text-slate-500">Gain / Plate:</span> {activeCal.gainSummary} · {activeCal.plateFormat}</div>
              </div>
              <div>
                <div className="font-semibold mb-1">Median Unstained Baseline (RFU)</div>
                <div className="flex flex-wrap gap-2">
                  {activeCal.channels.map((ch) => (
                    <span
                      key={ch}
                      className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]"
                    >
                      {ch}: {activeCal.unstainedBaseline[ch]?.toFixed(1) ?? '0'}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SpectralUnmixingViewProps {
  calibrations: CalibrationProfile[];
}

export const SpectralUnmixingView: React.FC<SpectralUnmixingViewProps> = ({ calibrations }) => {
  const [selectedCalId, setSelectedCalId] = useState<string>(calibrations[0]?.id || '');
  const [method, setMethod] = useState<'nnls' | 'linear-ols'>('nnls');
  const [sampleCsv, setSampleCsv] = useState(
    'DAPI,FITC,TRITC,Texas Red,Cy5\n4250,5180,2600,6300,6280\n85,5150,4980,1410,60',
  );
  const [result, setResult] = useState<UnmixingResult | null>(null);

  const activeCal = calibrations.find((c) => c.id === selectedCalId) || calibrations[0] || null;
  const diag = useMemo(
    () => (activeCal ? analyzeMixingMatrixConditioning(activeCal.mixingMatrix) : null),
    [activeCal],
  );

  const runUnmixing = () => {
    if (!activeCal) return;
    const lines = sampleCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.trim());
    const obs: Record<string, number>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(delimiter).map((p) => Number(p.trim()));
      const row: Record<string, number> = {};
      headers.forEach((h, idx) => {
        if (Number.isFinite(parts[idx])) row[h] = parts[idx];
      });
      obs.push(row);
    }
    const res = unmixObservations(
      obs,
      activeCal.channels,
      activeCal.fluorophores,
      activeCal.mixingMatrix,
      activeCal.unstainedBaseline,
      method,
    );
    setResult(res);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Spillover Correction &amp; Spectral Unmixing (NNLS / Linear)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Requires an experimentally measured single-stain calibration profile. SpectraLab NEVER silently corrects experimental data using theoretical spectra alone and always preserves original raw intensities.
        </p>
      </div>

      {!activeCal ? (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-5 text-sm text-amber-900 dark:text-amber-200">
          No empirical calibration profile found yet. Go to <strong>Empirical Calibration</strong> to import single-stain controls (or load the synthetic Harmony validation plate) before running quantitative unmixing.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-semibold text-slate-500">Empirical Calibration:</label>
                <select
                  value={activeCal.id}
                  onChange={(e) => setSelectedCalId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  {calibrations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.acquisitionDate})
                    </option>
                  ))}
                </select>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'nnls' | 'linear-ols')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="nnls">Non-Negative Least Squares (Lawson-Hanson NNLS)</option>
                  <option value="linear-ols">Unconstrained Linear Least Squares (OLS)</option>
                </select>
              </div>
              {diag && (
                <div className="flex items-center gap-2 font-mono">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full ${
                      diag.isWellConditioned
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                    }`}
                  >
                    {diag.isWellConditioned ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    Rank {diag.rank}/{diag.numFluorophores} · κ ={' '}
                    {Number.isFinite(diag.conditionNumber) ? diag.conditionNumber.toFixed(2) : '∞'}
                  </span>
                </div>
              )}
            </div>

            {diag && diag.warnings.length > 0 && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-2.5 text-red-800 dark:text-red-200">
                {diag.warnings.join(' ')}
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Observed Multiplex Intensities (CSV/TSV with columns: {activeCal.channels.join(', ')})
              </label>
              <textarea
                rows={4}
                value={sampleCsv}
                onChange={(e) => setSampleCsv(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={runUnmixing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-1.5 font-semibold"
              >
                <Play className="w-3.5 h-3.5" /> Run Spectral Unmixing
              </button>
            </div>
          </div>

          {result && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Original vs Unmixed Fluorescence Intensities (Original Measurements Preserved)
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  Condition # κ = {Number.isFinite(result.conditionNumber) ? result.conditionNumber : '∞'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
                    <tr>
                      <th className="px-3 py-2">Sample</th>
                      {result.channels.map((ch) => (
                        <th key={`raw-${ch}`} className="px-3 py-2 text-right">
                          Raw {ch}
                        </th>
                      ))}
                      {result.fluorophores.map((fl) => (
                        <th key={`corr-${fl}`} className="px-3 py-2 text-right text-brand-700 dark:text-brand-300">
                          Unmixed {fl}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-right">Residual RMS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {result.originalRows.map((orig, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-sans font-semibold">Obs #{idx + 1}</td>
                        {result.channels.map((ch) => (
                          <td key={`r-${ch}`} className="px-3 py-2 text-right text-slate-500">
                            {orig[ch] ?? 0}
                          </td>
                        ))}
                        {result.fluorophores.map((fl) => (
                          <td key={`c-${fl}`} className="px-3 py-2 text-right font-semibold text-brand-700 dark:text-brand-300">
                            {result.correctedRows[idx]?.[fl] ?? 0}
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right">{result.residualRmsPerRow[idx]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
