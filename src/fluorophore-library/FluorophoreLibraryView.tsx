import React, { useMemo, useState } from 'react';
import { Eye, Plus, Search, Upload } from 'lucide-react';
import {
  parseSpectrumCsv,
  scoreFluorophoreCompatibility,
} from '@/spectral-engine';
import { createUserImportedFluorophore } from '@/fluorophore-library/catalog';
import { MetricTooltip } from '@/components/Tooltip';
import type {
  CompatibilityStatus,
  FluorophoreCategory,
  FluorophoreRecord,
  MicroscopeProfile,
  SpectralEngineOptions,
} from '@/types';

interface FluorophoreLibraryViewProps {
  fluorophores: FluorophoreRecord[];
  profile: MicroscopeProfile;
  engineOptions: SpectralEngineOptions;
  onImportFluorophore: (record: FluorophoreRecord) => void;
  onInspectInViewer: (fluorophoreId: string) => void;
  onAddToPanel: (fluorophoreId: string, recommendedChannelId: string | null) => void;
}

const STATUS_LABELS: Record<CompatibilityStatus, { label: string; cls: string }> = {
  'compatible-under-assumptions': {
    label: 'Compatible (Assumptions)',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  'potentially-compatible': {
    label: 'Potentially Compatible',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  },
  'inefficient-excitation': {
    label: 'Inefficient Excitation',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  'inefficient-emission': {
    label: 'Inefficient Emission',
    cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  },
  'high-multiplex-interference': {
    label: 'High Multiplex Interference',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  },
  'insufficient-spectral-info': {
    label: 'Insufficient Spectral Info (Peak-Only)',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const FluorophoreLibraryView: React.FC<FluorophoreLibraryViewProps> = ({
  fluorophores,
  profile,
  engineOptions,
  onImportFluorophore,
  onInspectInViewer,
  onAddToPanel,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('all');
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'combined' | 'brightness' | 'separation' | 'name'>('combined');
  const [showImporter, setShowImporter] = useState(false);

  // CSV Importer state
  const [impName, setImpName] = useState('');
  const [impMfg, setImpMfg] = useState('');
  const [impFamily, setImpFamily] = useState('User Custom');
  const [impCategory, setImpCategory] = useState<FluorophoreCategory>('organic-dye');
  const [impEc, setImpEc] = useState('');
  const [impQy, setImpQy] = useState('');
  const [impConditions, setImpConditions] = useState('PBS pH 7.4');
  const [impSource, setImpSource] = useState('Experimental laboratory measurement / datasheet CSV');
  const [impExText, setImpExText] = useState('');
  const [impEmText, setImpEmText] = useState('');
  const [impFeedback, setImpFeedback] = useState<string | null>(null);

  const scoredList = useMemo(() => {
    return fluorophores.map((fl) => ({
      fl,
      compat: scoreFluorophoreCompatibility(fl, profile, engineOptions),
    }));
  }, [fluorophores, profile, engineOptions]);

  const families = useMemo(
    () => Array.from(new Set(fluorophores.map((f) => f.family))).sort(),
    [fluorophores],
  );
  const subcategories = useMemo(
    () => Array.from(new Set(fluorophores.map((f) => f.subcategory))).sort(),
    [fluorophores],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoredList
      .filter(({ fl, compat }) => {
        if (q) {
          const hay = `${fl.name} ${fl.family} ${fl.manufacturer} ${fl.synonyms.join(' ')} ${fl.subcategory}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (categoryFilter !== 'all' && fl.category !== categoryFilter) return false;
        if (subcategoryFilter !== 'all' && fl.subcategory !== subcategoryFilter) return false;
        if (familyFilter !== 'all' && fl.family !== familyFilter) return false;
        if (channelFilter !== 'all' && compat.recommendedChannelId !== channelFilter) return false;
        if (statusFilter !== 'all' && compat.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.fl.name.localeCompare(b.fl.name);
        if (sortBy === 'brightness') {
          return (b.compat.predictedBrightness ?? -1) - (a.compat.predictedBrightness ?? -1);
        }
        if (sortBy === 'separation') {
          const spA = a.compat.maxSpilloverRiskPercent ?? 9999;
          const spB = b.compat.maxSpilloverRiskPercent ?? 9999;
          if (spA !== spB) return spA - spB;
          return b.compat.combinedRelativeScore - a.compat.combinedRelativeScore;
        }
        return b.compat.combinedRelativeScore - a.compat.combinedRelativeScore;
      });
  }, [
    scoredList,
    query,
    categoryFilter,
    subcategoryFilter,
    familyFilter,
    channelFilter,
    statusFilter,
    sortBy,
  ]);

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!impName.trim()) {
      setImpFeedback('Enter a fluorophore name.');
      return;
    }
    const parsedEx = parseSpectrumCsv(impExText);
    const exPts = parsedEx.curve1;
    let emPts = parsedEx.mode === 'ex-em-pair' ? parsedEx.curve2 : [];
    const notes = [...parsedEx.notes];

    if (emPts.length < 2 && impEmText.trim()) {
      const parsedEm = parseSpectrumCsv(impEmText);
      emPts = parsedEm.curve1;
      notes.push(...parsedEm.notes);
    }

    if (exPts.length < 3 || emPts.length < 3) {
      setImpFeedback(
        'Provide at least 3 wavelength/intensity points for BOTH excitation and emission (either a 3-column wavelength,ex,em CSV or two separate 2-column CSV inputs).',
      );
      return;
    }

    const ecVal = impEc.trim() ? Number(impEc) : null;
    const qyVal = impQy.trim() ? Number(impQy) : null;

    const record = createUserImportedFluorophore({
      name: impName,
      manufacturer: impMfg,
      category: impCategory,
      family: impFamily,
      excitationSpectrum: exPts,
      emissionSpectrum: emPts,
      extinctionCoeff: Number.isFinite(ecVal) ? ecVal : null,
      quantumYield: Number.isFinite(qyVal) ? qyVal : null,
      measurementConditions: impConditions,
      sourceDetail: impSource,
    });
    onImportFluorophore(record);
    setImpFeedback(
      `Imported "${record.name}" (${exPts.length} Ex pts, ${emPts.length} Em pts; Ex peak ${record.exMax} nm, Em peak ${record.emMax} nm). ${notes.join(' ')}`,
    );
    setImpName('');
    setImpExText('');
    setImpEmText('');
  };

  const handleCsvFileLoad = async (file: File, target: 'ex-or-pair' | 'em') => {
    const text = await file.text();
    if (target === 'ex-or-pair') {
      setImpExText(text);
      if (!impName) setImpName(file.name.replace(/\.[^.]+$/, ''));
    } else {
      setImpEmText(text);
    }
  };

  const verifiedCount = fluorophores.filter((f) => f.dataCompleteness !== 'peak-only').length;
  const peakOnlyCount = fluorophores.filter((f) => f.dataCompleteness === 'peak-only').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Fluorophore Compatibility Browser
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Scored live against <strong>{profile.name}</strong> · {verifiedCount} full measured spectra, {peakOnlyCount} peak-only reference records (excluded from quantitative modeling).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImporter((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
        >
          <Upload className="w-3.5 h-3.5" />
          {showImporter ? 'Hide CSV Importer' : 'Import Real Spectrum CSV'}
        </button>
      </div>

      {/* Spectral CSV Importer Drawer */}
      {showImporter && (
        <form
          onSubmit={handleImportSubmit}
          className="rounded-xl border border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Import Measured Fluorophore Spectrum (CSV / TXT — Stored Locally in IndexedDB)
            </h3>
            <span className="text-[11px] text-slate-500">
              Supports 3-column (wavelength,ex,em) or separate 2-column Ex &amp; Em files
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Fluorophore Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Custom Dye 590"
                value={impName}
                onChange={(e) => setImpName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Manufacturer / Lab</label>
              <input
                type="text"
                placeholder="e.g. Biotium / In-house"
                value={impMfg}
                onChange={(e) => setImpMfg(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Category</label>
              <select
                value={impCategory}
                onChange={(e) => setImpCategory(e.target.value as FluorophoreCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              >
                <option value="organic-dye">Organic / Chemical Dye</option>
                <option value="fluorescent-protein">Fluorescent Protein</option>
                <option value="functional-probe">Functional Probe</option>
                <option value="user-custom">User Custom</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Family</label>
              <input
                type="text"
                value={impFamily}
                onChange={(e) => setImpFamily(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Extinction Coeff ε (M⁻¹cm⁻¹, optional)</label>
              <input
                type="number"
                placeholder="e.g. 95000"
                value={impEc}
                onChange={(e) => setImpEc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Quantum Yield Φ (0–1, optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                placeholder="e.g. 0.72"
                value={impQy}
                onChange={(e) => setImpQy(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Measurement Conditions</label>
              <input
                type="text"
                value={impConditions}
                onChange={(e) => setImpConditions(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Provenance / Source</label>
              <input
                type="text"
                value={impSource}
                onChange={(e) => setImpSource(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 dark:text-slate-300 font-medium">
                  Excitation CSV (or Combined 3-col wavelength,ex,em CSV)
                </label>
                <label className="text-brand-600 hover:underline cursor-pointer">
                  Load CSV File
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCsvFileLoad(f, 'ex-or-pair');
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={4}
                value={impExText}
                onChange={(e) => setImpExText(e.target.value)}
                placeholder={'wavelength,ex,em\n550,0.42,0.02\n570,1.00,0.18\n590,0.20,1.00\n620,0.01,0.45'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 dark:text-slate-300 font-medium">
                  Emission CSV (optional if 3-column file loaded on left)
                </label>
                <label className="text-brand-600 hover:underline cursor-pointer">
                  Load Em CSV File
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCsvFileLoad(f, 'em');
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={4}
                value={impEmText}
                onChange={(e) => setImpEmText(e.target.value)}
                placeholder={'wavelength,em\n570,0.18\n590,1.00\n620,0.45'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
              />
            </div>
          </div>

          {impFeedback && (
            <div className="text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/50 rounded-lg px-3 py-2">
              {impFeedback}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setImpName('Demo Custom Red 585');
                setImpExText(
                  'wavelength,ex,em\n540,0.15,0.00\n560,0.55,0.02\n575,0.92,0.08\n585,1.00,0.22\n600,0.45,0.78\n615,0.10,1.00\n630,0.02,0.68\n650,0.00,0.28\n680,0.00,0.05',
                );
                setImpEc('110000');
                setImpQy('0.75');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs"
            >
              Fill Sample CSV
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-1.5 text-xs font-semibold"
            >
              Save Imported Fluorophore
            </button>
          </div>
        </form>
      )}

      {/* Search & Multi-Facet Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
        <div className="lg:col-span-2 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Alexa, mScarlet, Hoechst, CF568, ATTO..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-2.5 py-1.5"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
        >
          <option value="all">All Categories</option>
          <option value="organic-dye">Chemical / Organic Dyes</option>
          <option value="fluorescent-protein">Fluorescent Proteins</option>
          <option value="functional-probe">Functional Probes</option>
          <option value="user-custom">User Imported</option>
        </select>
        <select
          aria-label="Filter by probe type"
          value={subcategoryFilter}
          onChange={(e) => setSubcategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
        >
          <option value="all">All Subcategories</option>
          {subcategories.map((sc) => (
            <option key={sc} value={sc}>
              {sc}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by family"
          value={familyFilter}
          onChange={(e) => setFamilyFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
        >
          <option value="all">All Families</option>
          {families.map((fam) => (
            <option key={fam} value={fam}>
              {fam}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by recommended channel"
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
        >
          <option value="all">All Channels</option>
          {profile.channels
            .filter((c) => c.enabled)
            .map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Sort fluorophores"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
        >
          <option value="combined">Sort: Combined Efficiency</option>
          <option value="brightness">Sort: Molecular Brightness</option>
          <option value="separation">Sort: Lowest Spillover Risk</option>
          <option value="name">Sort: Name (A–Z)</option>
        </select>
        <div className="lg:col-span-7 flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...Object.keys(STATUS_LABELS)] as string[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2 py-0.5 rounded-full border ${
                  statusFilter === st
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 hover:border-brand-400'
                }`}
              >
                {st === 'all' ? `All (${filtered.length})` : STATUS_LABELS[st as CompatibilityStatus].label}
              </button>
            ))}
          </div>
          <span>
            Note: Optical compatibility under current assumptions does NOT equal validated experimental antibody performance.
          </span>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-500 uppercase text-[11px] border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Fluorophore</th>
                <th className="px-3 py-2.5">Ex / Em (nm)</th>
                <th className="px-3 py-2.5">Rec. Channel</th>
                <th className="px-3 py-2.5">
                  <MetricTooltip
                    label="Ex Eff"
                    content="Mean normalized excitation coupling across the recommended channel's excitation band (0–100%)."
                  />
                </th>
                <th className="px-3 py-2.5">
                  <MetricTooltip
                    label="Em Coll"
                    content="Fraction of total integrated emission passing through the detection filter and detector QE curve (0–100%)."
                  />
                </th>
                <th className="px-3 py-2.5">
                  <MetricTooltip
                    label="Brightness"
                    content="Molecular brightness = (Extinction Coefficient × Quantum Yield) / 1000 when both verified values are available."
                  />
                </th>
                <th className="px-3 py-2.5">Max Spillover</th>
                <th className="px-3 py-2.5">Compatibility Status</th>
                <th className="px-3 py-2.5">Source</th>
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map(({ fl, compat }) => {
                const stMeta = STATUS_LABELS[compat.status];
                return (
                  <tr key={fl.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {fl.name}
                        {fl.states.length > 1 && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200">
                            {fl.states.length} states
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {fl.family} · {fl.manufacturer}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      {fl.exMax ?? '—'} / {fl.emMax ?? '—'}
                    </td>
                    <td className="px-3 py-2">
                      {compat.recommendedChannelName ? (
                        <div>
                          <span className="font-semibold">{compat.recommendedChannelName}</span>
                          {compat.alternativeChannels.length > 0 && (
                            <div className="text-[10px] text-slate-500">
                              Alt: {compat.alternativeChannels.map((a) => a.channelName).join(', ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {fl.dataCompleteness === 'peak-only'
                        ? 'N/A'
                        : `${(compat.excitationEfficiency * 100).toFixed(1)}%`}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {fl.dataCompleteness === 'peak-only'
                        ? 'N/A'
                        : `${(compat.emissionCollectionEfficiency * 100).toFixed(1)}%`}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {compat.predictedBrightness !== null ? compat.predictedBrightness.toFixed(1) : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {compat.maxSpilloverRiskPercent !== null
                        ? `${compat.maxSpilloverRiskPercent.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      {fl.sourceUrl ? (
                        <a
                          href={fl.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          {fl.dataSource}
                        </a>
                      ) : (
                        <span>{fl.dataSource}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {fl.dataCompleteness !== 'peak-only' && (
                          <button
                            type="button"
                            onClick={() => onInspectInViewer(fl.id)}
                            title="Inspect in Spectra Viewer"
                            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="w-3 h-3" /> View
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAddToPanel(fl.id, compat.recommendedChannelId)}
                          title="Add to Multiplex Panel"
                          className="inline-flex items-center gap-1 rounded bg-brand-600 hover:bg-brand-700 text-white px-2 py-1 text-[11px]"
                        >
                          <Plus className="w-3 h-3" /> Panel
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
