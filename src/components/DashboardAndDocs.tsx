import React, { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  Layers,
  Microscope,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { evaluatePanelConflicts } from '@/spillover';
import { SPECTRAL_MANIFEST } from '@/fluorophore-library/catalog';
import type {
  FluorophoreRecord,
  MicroscopeProfile,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverThresholds,
} from '@/types';

interface DashboardViewProps {
  profile: MicroscopeProfile;
  fluorophores: FluorophoreRecord[];
  markers: PanelMarker[];
  engineOptions: SpectralEngineOptions;
  thresholds: SpilloverThresholds;
  onNavigate: (tab: string) => void;
  onResetStarterPanel: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  fluorophores,
  markers,
  engineOptions,
  thresholds,
  onNavigate,
  onResetStarterPanel,
}) => {
  const flMap = useMemo(() => new Map(fluorophores.map((f) => [f.id, f])), [fluorophores]);
  const evaluation = useMemo(
    () => evaluatePanelConflicts(markers, flMap, profile, engineOptions, thresholds),
    [markers, flMap, profile, engineOptions, thresholds],
  );

  const verifiedCount = fluorophores.filter((f) => f.dataCompleteness !== 'peak-only').length;
  const peakOnlyCount = fluorophores.filter((f) => f.dataCompleteness === 'peak-only').length;
  const errors = evaluation.issues.filter((i) => i.severity === 'error').length;
  const warnings = evaluation.issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-brand-900 to-slate-900 text-white p-6 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold tracking-wide">
              SpectraLab v0.1.0 — Multiplex Imaging Foundation · Research Use Only
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              AI-Assisted Multiplex Antibody &amp; Fluorophore Panel Designer
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              100% browser-native spectral integration, directional spillover analysis, biological contamination modeling, and constraint-based panel optimization — no external server or AI account required.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('panel-designer')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white text-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100"
            >
              Open Panel Designer <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetStarterPanel}
              className="rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-medium"
            >
              Load Oncology Starter Panel
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Microscope</span>
            <Microscope className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-sm font-bold mt-1.5 truncate" title={profile.name}>
            {profile.name}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {profile.channels.filter((c) => c.enabled).length}/{profile.channels.length} channels enabled ·{' '}
            {profile.isNominalConfiguration ? 'Nominal Optics' : 'Measured Curves'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Verified Spectral Library</span>
            <Database className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{verifiedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Full measured spectra (+{peakOnlyCount} peak-only refs)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Multiplex Panel</span>
            <Layers className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{markers.length} Markers</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {markers.filter((m) => m.lockedFluorophore).length} locked ·{' '}
            {new Set(markers.map((m) => m.imagingRound)).size} imaging round(s)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Panel Health Diagnostics</span>
            <Activity className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono mt-1">
            <span className={errors > 0 ? 'text-red-600' : 'text-emerald-600'}>{errors}</span>
            <span className="text-sm font-normal text-slate-400"> err · </span>
            <span className="text-amber-600">{warnings}</span>
            <span className="text-sm font-normal text-slate-400"> warn</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Evaluate in Spillover Analyzer &amp; Optimizer
          </div>
        </div>
      </div>

      {/* Optical Channel Band Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Active Microscope Optical Configuration Overview</h3>
          <button
            type="button"
            onClick={() => onNavigate('microscope')}
            className="text-xs text-brand-600 dark:text-brand-400 hover:underline"
          >
            Edit Optical Profile →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {profile.channels.map((ch) => (
            <div
              key={ch.id}
              className={`rounded-lg border p-2.5 text-xs ${
                ch.enabled
                  ? 'border-slate-200 dark:border-slate-700'
                  : 'border-dashed border-slate-300 dark:border-slate-800 opacity-50'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: ch.displayColor }}
                />
                {ch.name}
              </div>
              <div className="font-mono text-[10px] text-slate-500 mt-1">
                Ex: {ch.excitationBandwidthNm !== null ? `${ch.excitationCenterNm}/${ch.excitationBandwidthNm}` : `${ch.excitationCenterNm}*`}
              </div>
              <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                Em: {ch.emissionCenterNm}/{ch.emissionBandwidthNm}
              </div>
              <div className="text-[9px] text-slate-400 truncate mt-0.5" title={ch.dichroicLabel}>
                DM: {ch.dichroicLabel}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Workflow Quick Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('spectra-viewer')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-500 transition"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            1. Inspect &amp; Compare Spectra
          </div>
          <p className="text-slate-500 mt-1">
            Overlay real FPbase excitation (dashed) and emission (solid) curves against your microscope&apos;s shaded detection windows.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('spillover')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-500 transition"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            2. Quantify Directional Spillover
          </div>
          <p className="text-slate-500 mt-1">
            Review unclipped spillover matrices, sequential vs simultaneous illumination, and biological contamination S/B risks.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('optimizer')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-500 transition"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-brand-600" /> 3. Auto-Optimize Panel
          </div>
          <p className="text-slate-500 mt-1">
            Run Web-Worker combinatorial optimization across 7 scientific priorities while keeping essential probes locked.
          </p>
        </button>
      </div>
    </div>
  );
};

export const DocumentationView: React.FC = () => {
  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Scientific Methods, Data Provenance &amp; Security Documentation
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Transparent equations, modeling assumptions, data licenses, and verification boundaries for SpectraLab v0.1.0.
        </p>
      </div>

      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Research Use Only — Scientific Validation Notice</div>
          <p className="mt-1">
            Passing automated software unit and browser tests confirms numerical implementation fidelity — it does NOT constitute experimental validation of an antibody panel on a physical microscope. Always validate with unstained, single-stain, and FMO controls.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs leading-relaxed">
        <section>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            1. Deterministic Spectral Integration Model
          </h3>
          <ul className="list-disc pl-5 mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
            <li>
              <strong>Wavelength-aligned trapezoidal quadrature:</strong> Measured spectra and optical filter curves are linearly interpolated ONLY within their measured support <code>[minWave, maxWave]</code> with zero extrapolation. Measured spectrum knots are merged into the integration grid for exact piecewise-linear quadrature.
            </li>
            <li>
              <strong>Excitation coupling X(i, j):</strong> Peak-normalized excitation/absorption spectrum integrated against normalized excitation illumination × excitation filter × dichroic excitation curve (in <code>[0, 1]</code>). In simultaneous illumination groups, active excitation sources sum weighted by relative source power.
            </li>
            <li>
              <strong>Emission collection E(i, j):</strong> Fraction of total integrated emission passing through emission filter × dichroic emission curve × detector QE curve (<code>0..1</code>).
            </li>
            <li>
              <strong>Molecular brightness:</strong> When verified extinction coefficient (ε) and quantum yield (Φ) are available, relative brightness is <code>(ε × Φ) / 1000</code>. Because excitation curves are peak-normalized to 1.0, ε is never double-counted.
            </li>
            <li>
              <strong>Directional spillover:</strong> <code>Spillover(i, j) = 100 × Signal(i, j) / Signal(i, primary(i))</code>. Values exceeding 100% are preserved unclipped; primary signals at or below detection threshold are flagged <code>UNDEFINED</code>.
            </li>
          </ul>
        </section>

        <section>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            2. Bundled Spectral Dataset &amp; Attribution
          </h3>
          <div className="mt-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 font-mono text-[11px] space-y-1">
            <div>Dataset Version: {SPECTRAL_MANIFEST.datasetVersion}</div>
            <div>Verified Full-Spectrum Fluorophores: {SPECTRAL_MANIFEST.verifiedFullSpectraCount} ({SPECTRAL_MANIFEST.verifiedOrganicDyeCount} organic dyes, {SPECTRAL_MANIFEST.verifiedFluorescentProteinCount} fluorescent proteins, {SPECTRAL_MANIFEST.verifiedFunctionalProbeCount} functional probes)</div>
            <div>Multi-State Fluorophores: {SPECTRAL_MANIFEST.multiStateFluorophoreCount} (Dendra2, Kaede, mEos3.2)</div>
            <div>Peak-Only Reference Records (excluded from quantitative modeling): {SPECTRAL_MANIFEST.peakOnlyReferenceCount}</div>
            <div>SHA-256 Checksum: {SPECTRAL_MANIFEST.verifiedSpectraSha256}</div>
          </div>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Verified spectra are sourced from <strong>FPbase</strong> (Lambert, TJ, <em>Nature Methods</em> 2019, 16:277–278, doi:10.1038/s41592-019-0352-8), published under the FPbase Open Data Policy (copyright-free for non-commercial and commercial use; CC BY-SA 4.0 attribution). Proprietary vendor spectral databases are NOT scraped or redistributed; use CSV import to analyze vendor-exported spectra locally.
          </p>
        </section>

        <section>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            3. Privacy, Local Processing &amp; Zero-Telemetry Architecture
          </h3>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            All spectral integration, panel optimization (Web Worker), empirical calibration, NNLS unmixing, and project storage (IndexedDB) execute strictly inside your local web browser. No confidential target lists, antibody inventories, or optical configurations are sent to external servers or AI services.
          </p>
        </section>
      </div>
    </div>
  );
};
