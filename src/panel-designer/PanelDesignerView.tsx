import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Info,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { calculateDyeInChannel } from '@/spectral-engine';
import { evaluatePanelConflicts } from '@/spillover';
import { recommendAlternativeFluorophores } from '@/panel-optimizer';
import {
  instantiateTemplateMarkers,
  ONCOLOGY_TEMPLATES,
} from '@/fluorophore-library/catalog';
import type {
  AntibodyInventoryItem,
  AssayMode,
  FluorophoreRecord,
  MicroscopeProfile,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverThresholds,
  StainingType,
  TargetAbundance,
} from '@/types';

interface PanelDesignerViewProps {
  markers: PanelMarker[];
  onChangeMarkers: (markers: PanelMarker[]) => void;
  fluorophores: FluorophoreRecord[];
  profile: MicroscopeProfile;
  engineOptions: SpectralEngineOptions;
  thresholds: SpilloverThresholds;
  inventory: AntibodyInventoryItem[];
  onOpenOptimizer: () => void;
  onSyncPanelToViewer: () => void;
}

export const PanelDesignerView: React.FC<PanelDesignerViewProps> = ({
  markers,
  onChangeMarkers,
  fluorophores,
  profile,
  engineOptions,
  thresholds,
  inventory,
  onOpenOptimizer,
  onSyncPanelToViewer,
}) => {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(ONCOLOGY_TEMPLATES[0].id);
  const [templateCaveats, setTemplateCaveats] = useState<string[]>([]);
  const [recMarkerId, setRecMarkerId] = useState<string | null>(null);

  const flMap = useMemo(() => new Map(fluorophores.map((f) => [f.id, f])), [fluorophores]);
  const chMap = useMemo(() => new Map(profile.channels.map((c) => [c.id, c])), [profile]);
  const enabledChannels = useMemo(
    () => profile.channels.filter((c) => c.enabled),
    [profile],
  );

  const evaluation = useMemo(
    () => evaluatePanelConflicts(markers, flMap, profile, engineOptions, thresholds),
    [markers, flMap, profile, engineOptions, thresholds],
  );

  const recommendations = useMemo(() => {
    if (!recMarkerId) return [];
    return recommendAlternativeFluorophores(
      recMarkerId,
      markers,
      fluorophores,
      profile,
      engineOptions,
      { inventory, topK: 6 },
    );
  }, [recMarkerId, markers, fluorophores, profile, engineOptions, inventory]);

  const updateMarker = (id: string, patch: Partial<PanelMarker>) => {
    onChangeMarkers(markers.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const addMarker = () => {
    const usedIds = new Set(markers.map((m) => m.assignedChannelId));
    const freeCh = enabledChannels.find((c) => !usedIds.has(c.id)) || enabledChannels[0];
    const next: PanelMarker = {
      id: `marker-${Date.now()}`,
      targetProtein: `Target ${markers.length + 1}`,
      pathway: 'Oncology',
      abundance: 'medium',
      subcellularLocalization: 'Nucleus',
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: 'Rabbit',
      isotype: 'IgG',
      stainingType: 'direct-conjugate',
      secondaryAntibody: '',
      fluorophoreId: null,
      fluorophoreStateId: null,
      assignedChannelId: freeCh?.id || null,
      imagingRound: 1,
      assayMode: 'fixed-cell',
      fixationMethod: '4% PFA',
      permeabilizationMethod: '0.1% Triton X-100',
      importance: 'high',
      lockedFluorophore: false,
      lockedChannel: false,
      estimatedPrimaryIntensity: null,
      stainingEfficiency: 1.0,
      degreeOfLabeling: 3,
      autofluorescenceBaseline: 0.05,
      notes: '',
    };
    onChangeMarkers([...markers, next]);
  };

  const loadTemplate = () => {
    const tpl = ONCOLOGY_TEMPLATES.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;
    const nextMarkers = instantiateTemplateMarkers(tpl, fluorophores, profile);
    onChangeMarkers(nextMarkers);
    setTemplateCaveats(tpl.workflowCaveats);
    setRecMarkerId(null);
  };

  const errorCount = evaluation.issues.filter((i) => i.severity === 'error').length;
  const warnCount = evaluation.issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Multiplex Antibody Panel Designer
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Assign targets, staining workflows, locks, and fluorophores. Direct conjugates sharing the same host species are NOT falsely flagged.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncPanelToViewer}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            Plot Panel in Spectra Viewer
          </button>
          <button
            type="button"
            onClick={onOpenOptimizer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Optimize Panel
          </button>
          <button
            type="button"
            onClick={addMarker}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Marker
          </button>
        </div>
      </div>

      {/* Oncology Panel Template Loader */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            Oncology Assay Templates:
          </span>
          <select
            aria-label="Select oncology panel template"
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          >
            {ONCOLOGY_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.markers.length} candidate markers)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadTemplate}
            className="rounded-lg border border-brand-500 text-brand-700 dark:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950/50 px-3 py-1.5 font-medium"
          >
            Load Editable Template
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`px-2 py-0.5 rounded-full font-semibold ${
              errorCount > 0
                ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
            }`}
          >
            {errorCount} Error(s)
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
            {warnCount} Warning(s)
          </span>
        </div>
      </div>

      {templateCaveats.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <div className="font-semibold">Template Workflow Caveats (Not Automatically Validated):</div>
          <ul className="list-disc pl-5 space-y-0.5">
            {templateCaveats.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Panel Editor Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 uppercase text-[10px] border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-2.5 py-2">Lock</th>
                <th className="px-2.5 py-2">Rnd</th>
                <th className="px-2.5 py-2">Target &amp; Localization</th>
                <th className="px-2.5 py-2">Abundance / Mode</th>
                <th className="px-2.5 py-2">Staining &amp; Host</th>
                <th className="px-2.5 py-2">Fluorophore</th>
                <th className="px-2.5 py-2">Channel</th>
                <th className="px-2.5 py-2">Ex / Em Eff</th>
                <th className="px-2.5 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {markers.map((m) => {
                const fl = m.fluorophoreId ? flMap.get(m.fluorophoreId) : undefined;
                const ch = m.assignedChannelId ? chMap.get(m.assignedChannelId) : undefined;
                const calc =
                  fl && ch
                    ? calculateDyeInChannel(fl, ch, enabledChannels, engineOptions, m.fluorophoreStateId)
                    : null;
                const markerHasError = evaluation.issues.some(
                  (i) => i.severity === 'error' && i.markerIds.includes(m.id),
                );
                return (
                  <tr
                    key={m.id}
                    className={
                      markerHasError
                        ? 'bg-red-50/40 dark:bg-red-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        title={
                          m.lockedFluorophore
                            ? 'Locked for optimizer (click to unlock)'
                            : 'Unlocked (click to lock fluorophore & channel)'
                        }
                        onClick={() =>
                          updateMarker(m.id, {
                            lockedFluorophore: !m.lockedFluorophore,
                            lockedChannel: !m.lockedFluorophore,
                          })
                        }
                        className={`p-1.5 rounded-lg border ${
                          m.lockedFluorophore
                            ? 'border-amber-400 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        {m.lockedFluorophore ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={m.imagingRound}
                        aria-label={`Imaging round for ${m.targetProtein}`}
                        onChange={(e) =>
                          updateMarker(m.id, { imagingRound: Math.max(1, Number(e.target.value)) })
                        }
                        className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 font-mono"
                      />
                    </td>
                    <td className="px-2.5 py-2 min-w-[170px] space-y-1">
                      <input
                        type="text"
                        value={m.targetProtein}
                        aria-label="Target protein"
                        onChange={(e) => updateMarker(m.id, { targetProtein: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-semibold"
                      />
                      <input
                        type="text"
                        value={m.subcellularLocalization}
                        placeholder="Localization (e.g. Nucleus)"
                        onChange={(e) =>
                          updateMarker(m.id, { subcellularLocalization: e.target.value })
                        }
                        className="w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px]"
                      />
                    </td>
                    <td className="px-2.5 py-2 space-y-1 min-w-[125px]">
                      <select
                        value={m.abundance}
                        aria-label={`Abundance for ${m.targetProtein}`}
                        onChange={(e) =>
                          updateMarker(m.id, { abundance: e.target.value as TargetAbundance })
                        }
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
                      >
                        <option value="very-low">Very Low</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="very-high">Very High</option>
                      </select>
                      <select
                        value={m.assayMode}
                        aria-label={`Assay mode for ${m.targetProtein}`}
                        onChange={(e) =>
                          updateMarker(m.id, { assayMode: e.target.value as AssayMode })
                        }
                        className="w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[11px]"
                      >
                        <option value="fixed-cell">Fixed-Cell</option>
                        <option value="live-cell">Live-Cell</option>
                        <option value="organoid-fixed">Organoid (Fixed)</option>
                        <option value="organoid-live">Organoid (Live)</option>
                      </select>
                    </td>
                    <td className="px-2.5 py-2 space-y-1 min-w-[155px]">
                      <select
                        value={m.stainingType}
                        aria-label={`Staining type for ${m.targetProtein}`}
                        onChange={(e) =>
                          updateMarker(m.id, { stainingType: e.target.value as StainingType })
                        }
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
                      >
                        <option value="direct-conjugate">Direct Conjugate</option>
                        <option value="indirect-secondary">Indirect Secondary</option>
                        <option value="functional-probe">Functional Probe</option>
                        <option value="fluorescent-protein">Fluorescent Protein</option>
                      </select>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          placeholder="Host (Rabbit)"
                          value={m.hostSpecies}
                          onChange={(e) => updateMarker(m.id, { hostSpecies: e.target.value })}
                          className="w-1/2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[11px]"
                        />
                        <input
                          type="text"
                          placeholder="Isotype"
                          value={m.isotype}
                          onChange={(e) => updateMarker(m.id, { isotype: e.target.value })}
                          className="w-1/2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[11px]"
                        />
                      </div>
                    </td>
                    <td className="px-2.5 py-2 min-w-[185px] space-y-1">
                      <select
                        value={m.fluorophoreId || ''}
                        aria-label={`Fluorophore for ${m.targetProtein}`}
                        onChange={(e) => {
                          const newFl = flMap.get(e.target.value);
                          updateMarker(m.id, {
                            fluorophoreId: e.target.value || null,
                            fluorophoreStateId: newFl?.defaultStateId || null,
                          });
                        }}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
                      >
                        <option value="">-- Select Fluorophore --</option>
                        {fluorophores.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.exMax ?? '?'}/{f.emMax ?? '?'})
                            {f.dataCompleteness === 'peak-only' ? ' [Peak-Only]' : ''}
                          </option>
                        ))}
                      </select>
                      {fl && fl.states.length > 1 && (
                        <select
                          value={m.fluorophoreStateId || fl.defaultStateId}
                          onChange={(e) =>
                            updateMarker(m.id, { fluorophoreStateId: e.target.value })
                          }
                          className="w-full rounded border border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/30 px-1.5 py-0.5 text-[11px]"
                        >
                          {fl.states.map((st) => (
                            <option key={st.id} value={st.id}>
                              State: {st.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-2.5 py-2 min-w-[125px]">
                      <select
                        value={m.assignedChannelId || ''}
                        aria-label={`Assigned channel for ${m.targetProtein}`}
                        onChange={(e) =>
                          updateMarker(m.id, { assignedChannelId: e.target.value || null })
                        }
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1"
                      >
                        <option value="">-- Channel --</option>
                        {profile.channels.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {!c.enabled ? '(Disabled)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2.5 py-2 font-mono whitespace-nowrap">
                      {calc && calc.isQuantitativeValid ? (
                        <div>
                          <div>Ex {(calc.excitationEfficiency * 100).toFixed(0)}%</div>
                          <div>Em {(calc.detectorWeightedEmission * 100).toFixed(0)}%</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">N/A</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRecMarkerId(recMarkerId === m.id ? null : m.id)}
                          className="rounded border border-brand-400 text-brand-700 dark:text-brand-300 px-2 py-1 text-[11px] font-medium hover:bg-brand-50 dark:hover:bg-brand-950/40"
                        >
                          Alternatives
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${m.targetProtein}`}
                          onClick={() => onChangeMarkers(markers.filter((x) => x.id !== m.id))}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Inline AI-Assisted Alternative Fluorophore Recommendations Drawer */}
      {recMarkerId && (
        <div className="rounded-xl border border-brand-300 dark:border-brand-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-brand-600" />
              Ranked Alternative Fluorophore Recommendations for{' '}
              {markers.find((m) => m.id === recMarkerId)?.targetProtein}
            </h3>
            <button
              type="button"
              onClick={() => setRecMarkerId(null)}
              className="text-xs text-slate-500 hover:underline"
            >
              Close
            </button>
          </div>
          {recommendations.length === 0 ? (
            <p className="text-xs text-slate-500">
              No higher-efficiency compatible alternatives found among available enabled channels. Check if channels are locked or disabled.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recommendations.map((rec) => (
                <div
                  key={`${rec.recommendedFluorophoreId}-${rec.recommendedChannelId}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {rec.recommendedFluorophoreName}
                      </span>{' '}
                      <span className="text-brand-600 dark:text-brand-400 font-semibold">
                        → {rec.recommendedChannelName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const fl = flMap.get(rec.recommendedFluorophoreId);
                        updateMarker(rec.markerId, {
                          fluorophoreId: rec.recommendedFluorophoreId,
                          fluorophoreStateId: fl?.defaultStateId || null,
                          assignedChannelId: rec.recommendedChannelId,
                        });
                        setRecMarkerId(null);
                      }}
                      className="rounded bg-brand-600 hover:bg-brand-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                    >
                      Apply
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Ex {(rec.excitationEfficiency * 100).toFixed(1)}%</span>
                    <span>Em {(rec.emissionCollectionEfficiency * 100).toFixed(1)}%</span>
                    <span>Max Spillover {rec.maxPanelSpilloverPercent.toFixed(1)}%</span>
                    <span>Score {rec.score.toFixed(1)}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {rec.rationale}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Real-Time Conflict & Compatibility Diagnostics */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <h3 className="text-sm font-semibold">
          Panel Compatibility &amp; Conflict Diagnostics ({evaluation.issues.length})
        </h3>
        {evaluation.issues.length === 0 ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">
            No optical, spillover, or staining-workflow conflicts flagged under current planning thresholds. Verify empirically with single-stain controls.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {evaluation.issues.map((issue) => (
              <div
                key={issue.id}
                className={`rounded-lg border p-2.5 text-xs flex items-start gap-2.5 ${
                  issue.severity === 'error'
                    ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                    : issue.severity === 'warning'
                      ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                      : 'border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200'
                }`}
              >
                {issue.severity === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : issue.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">{issue.title}</div>
                  <div className="text-[11px] opacity-90 mt-0.5">{issue.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
