import React, { useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { parseSpectrumCsv } from '@/spectral-engine';
import { SUPPORTED_MICROSCOPE_TEMPLATES } from '@/fluorophore-library/catalog';
import { triggerFileDownload } from '@/reporting';
import type {
  ExcitationSourceType,
  MicroscopeModality,
  MicroscopeProfile,
  OpticalChannelConfig,
} from '@/types';

interface MicroscopeProfilesViewProps {
  profiles: MicroscopeProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onSaveProfile: (profile: MicroscopeProfile) => void;
  onDeleteProfile: (id: string) => void;
}

const CHANNEL_PALETTE = ['#3b82f6', '#06b6d4', '#22c55e', '#eab308', '#f97316', '#ef4444', '#a855f7', '#ec4899'];

export const MicroscopeProfilesView: React.FC<MicroscopeProfilesViewProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
}) => {
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const [editingChannelId, setEditingChannelId] = useState<string | null>(
    activeProfile?.channels[0]?.id || null,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [selectedBlankTemplate, setSelectedBlankTemplate] = useState<string>(
    SUPPORTED_MICROSCOPE_TEMPLATES[0].name,
  );

  if (!activeProfile) return null;

  const editingChannel =
    activeProfile.channels.find((c) => c.id === editingChannelId) || activeProfile.channels[0];

  const updateActiveProfile = (updater: (prev: MicroscopeProfile) => MicroscopeProfile) => {
    const next = updater(activeProfile);
    const hasMeasured = next.channels.some(
      (c) =>
        c.excitationFilterCurve ||
        c.emissionFilterCurve ||
        c.dichroicExcitationCurve ||
        c.dichroicEmissionCurve ||
        c.detectorQeCurve,
    );
    onSaveProfile({
      ...next,
      isNominalConfiguration: !hasMeasured,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateChannel = (channelId: string, patch: Partial<OpticalChannelConfig>) => {
    updateActiveProfile((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => {
        if (ch.id !== channelId) return ch;
        const merged = { ...ch, ...patch };
        merged.isNominal = !(
          merged.excitationFilterCurve ||
          merged.emissionFilterCurve ||
          merged.dichroicExcitationCurve ||
          merged.dichroicEmissionCurve ||
          merged.detectorQeCurve
        );
        return merged;
      }),
    }));
  };

  const handleDuplicate = () => {
    const copy: MicroscopeProfile = {
      ...JSON.parse(JSON.stringify(activeProfile)),
      id: `scope-${Date.now()}`,
      name: `${activeProfile.name} (Copy)`,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onSaveProfile(copy);
    onSelectProfile(copy.id);
    setStatusMessage(`Duplicated profile as "${copy.name}".`);
  };

  const handleCreateFromShell = () => {
    const tpl =
      SUPPORTED_MICROSCOPE_TEMPLATES.find((t) => t.name === selectedBlankTemplate) ||
      SUPPORTED_MICROSCOPE_TEMPLATES[0];
    const now = new Date().toISOString();
    const newProfile: MicroscopeProfile = {
      id: `scope-${Date.now()}`,
      name: tpl.name,
      modality: tpl.modality,
      manufacturer: tpl.manufacturer,
      model: tpl.name,
      description: `${tpl.note} No factory optics are fabricated; enter verified manufacturer specifications.`,
      isDefault: false,
      isNominalConfiguration: true,
      filterFamilies: [],
      hardwareNotes: [
        'User-created profile shell. Enter verified optical specifications from your instrument datasheet or import measured CSV filter curves.',
      ],
      channels: [
        {
          id: `ch-${Date.now()}-1`,
          name: 'Channel 1 (Edit Specs)',
          displayColor: '#3b82f6',
          enabled: true,
          excitationCenterNm: 405,
          excitationBandwidthNm: 20,
          assumedNarrowLineBandwidthNm: 4,
          excitationSourceType: 'unspecified',
          laserWavelengthNm: null,
          relativeSourcePower: 1.0,
          sourcePowerMeasured: false,
          excitationFilterCurve: null,
          dichroicLabel: 'User-supplied',
          dichroicExcitationCurve: null,
          dichroicEmissionCurve: null,
          emissionCenterNm: 450,
          emissionBandwidthNm: 40,
          emissionFilterCurve: null,
          detectorQeCurve: null,
          detectorGain: 1.0,
          exposureTimeMs: 100,
          filterFamily: 'Custom',
          acquisitionRound: 1,
          simultaneousGroupId: null,
          mutuallyExclusiveWith: [],
          hardwareAnnotation: 'Placeholder channel — replace with verified instrument datasheet values.',
          isNominal: true,
        },
      ],
      attachedSpecSheet: null,
      createdAt: now,
      updatedAt: now,
    };
    onSaveProfile(newProfile);
    onSelectProfile(newProfile.id);
    setEditingChannelId(newProfile.channels[0].id);
    setStatusMessage(`Created blank profile shell "${newProfile.name}" — enter verified optics.`);
  };

  const handleAddChannel = () => {
    const idx = activeProfile.channels.length;
    const newCh: OpticalChannelConfig = {
      id: `ch-${Date.now()}`,
      name: `Channel ${idx + 1}`,
      displayColor: CHANNEL_PALETTE[idx % CHANNEL_PALETTE.length],
      enabled: true,
      excitationCenterNm: 488,
      excitationBandwidthNm: 20,
      assumedNarrowLineBandwidthNm: 4,
      excitationSourceType: 'led-filtered',
      laserWavelengthNm: null,
      relativeSourcePower: 1.0,
      sourcePowerMeasured: false,
      excitationFilterCurve: null,
      dichroicLabel: 'Custom',
      dichroicExcitationCurve: null,
      dichroicEmissionCurve: null,
      emissionCenterNm: 525,
      emissionBandwidthNm: 30,
      emissionFilterCurve: null,
      detectorQeCurve: null,
      detectorGain: 1.0,
      exposureTimeMs: 100,
      filterFamily: 'Custom',
      acquisitionRound: 1,
      simultaneousGroupId: null,
      mutuallyExclusiveWith: [],
      hardwareAnnotation: null,
      isNominal: true,
    };
    updateActiveProfile((prev) => ({ ...prev, channels: [...prev.channels, newCh] }));
    setEditingChannelId(newCh.id);
  };

  const handleCurveUpload = async (
    channelId: string,
    field:
      | 'excitationFilterCurve'
      | 'emissionFilterCurve'
      | 'dichroicExcitationCurve'
      | 'dichroicEmissionCurve'
      | 'detectorQeCurve',
    file: File,
  ) => {
    const text = await file.text();
    const parsed = parseSpectrumCsv(text);
    if (parsed.curve1.length < 2) {
      setStatusMessage(`Could not parse valid wavelength/transmission pairs from ${file.name}.`);
      return;
    }
    updateChannel(channelId, { [field]: parsed.curve1 });
    setStatusMessage(
      `Loaded ${parsed.curve1.length} points from ${file.name} into ${field}. ${parsed.notes.join(' ')}`,
    );
  };

  const handleSpecSheetUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      updateActiveProfile((prev) => ({
        ...prev,
        attachedSpecSheet: {
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          dataUrl: String(reader.result || ''),
        },
      }));
      setStatusMessage(`Attached specification sheet "${file.name}" locally in browser storage.`);
    };
    reader.readAsDataURL(file);
  };

  const handleExportProfile = () => {
    triggerFileDownload(
      JSON.stringify(activeProfile, null, 2),
      `${activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
      'application/json',
    );
  };

  const handleImportProfile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as MicroscopeProfile;
      if (!parsed.name || !Array.isArray(parsed.channels)) {
        throw new Error('Missing name or channels array');
      }
      const imported: MicroscopeProfile = {
        ...parsed,
        id: `scope-imp-${Date.now()}`,
        isDefault: false,
        updatedAt: new Date().toISOString(),
      };
      onSaveProfile(imported);
      onSelectProfile(imported.id);
      setStatusMessage(`Imported microscope profile "${imported.name}".`);
    } catch (err) {
      setStatusMessage(
        `Profile import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`,
      );
    }
  };

  const toggleMutuallyExclusive = (chId: string, otherId: string) => {
    const ch = activeProfile.channels.find((c) => c.id === chId);
    if (!ch) return;
    const exists = ch.mutuallyExclusiveWith.includes(otherId);
    updateActiveProfile((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => {
        if (c.id === chId) {
          return {
            ...c,
            mutuallyExclusiveWith: exists
              ? c.mutuallyExclusiveWith.filter((x) => x !== otherId)
              : [...c.mutuallyExclusiveWith, otherId],
          };
        }
        if (c.id === otherId) {
          return {
            ...c,
            mutuallyExclusiveWith: exists
              ? c.mutuallyExclusiveWith.filter((x) => x !== chId)
              : Array.from(new Set([...c.mutuallyExclusiveWith, chId])),
          };
        }
        return c;
      }),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Microscope Optical Profiles
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Configure nominal or measured excitation filters, dichroics, emission bands, detector QE, and acquisition rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDuplicate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={handleExportProfile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportProfile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/40 px-3 py-2 text-xs text-brand-800 dark:text-brand-200 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="underline ml-2">
            Dismiss
          </button>
        </div>
      )}

      {/* Profile Selector + Blank Instrument Shell Creator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Microscope Profile
            </label>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                activeProfile.isNominalConfiguration
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
              }`}
            >
              {activeProfile.isNominalConfiguration
                ? 'Nominal Optical Model (No Measured Curves Yet)'
                : 'Includes Measured Optical Curves'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelectProfile(p.id);
                  setEditingChannelId(p.channels[0]?.id || null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  p.id === activeProfile.id
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-brand-400'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Profile Name</label>
              <input
                type="text"
                value={activeProfile.name}
                onChange={(e) => updateActiveProfile((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Modality</label>
              <select
                value={activeProfile.modality}
                onChange={(e) =>
                  updateActiveProfile((prev) => ({
                    ...prev,
                    modality: e.target.value as MicroscopeModality,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="high-content-imaging">High-Content Imaging (HCI)</option>
                <option value="widefield">Widefield Fluorescence</option>
                <option value="spinning-disk-confocal">Spinning-Disk Confocal</option>
                <option value="laser-scanning-confocal">Laser-Scanning Confocal</option>
                <option value="custom">Custom Optical System</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Specification Sheet Attachment</label>
              <div className="flex items-center gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs cursor-pointer hover:border-brand-500">
                  <FileText className="w-3.5 h-3.5" />
                  {activeProfile.attachedSpecSheet
                    ? activeProfile.attachedSpecSheet.fileName
                    : 'Attach PDF / Image'}
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleSpecSheetUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {activeProfile.attachedSpecSheet && (
                  <a
                    href={activeProfile.attachedSpecSheet.dataUrl}
                    download={activeProfile.attachedSpecSheet.fileName}
                    className="text-xs text-brand-600 underline"
                  >
                    Open
                  </a>
                )}
              </div>
            </div>
          </div>

          {!activeProfile.isDefault && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => onDeleteProfile(activeProfile.id)}
                className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Custom Profile
              </button>
            </div>
          )}
        </div>

        {/* Create New Instrument Profile Shell */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            New Custom Instrument Shell
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No fabricated factory specs are provided. Select an instrument family to create a blank shell and populate verified datasheet values.
          </p>
          <select
            value={selectedBlankTemplate}
            onChange={(e) => setSelectedBlankTemplate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {SUPPORTED_MICROSCOPE_TEMPLATES.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCreateFromShell}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> Create User-Supplied Profile
          </button>
        </div>
      </div>

      {/* Hardware Notes & Filter Families */}
      {activeProfile.hardwareNotes.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            Hardware Assumptions &amp; Specification Caveats
          </div>
          <ul className="list-disc pl-5 text-xs text-amber-900/90 dark:text-amber-200/90 space-y-1">
            {activeProfile.hardwareNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
          {activeProfile.filterFamilies.length > 0 && (
            <div className="pt-2 grid grid-cols-1 md:grid-cols-3 gap-2">
              {activeProfile.filterFamilies.map((fam) => (
                <div
                  key={fam.name}
                  className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-900/40 p-2.5 text-xs"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{fam.name}</div>
                  <div className="font-mono text-[11px] text-brand-700 dark:text-brand-300 mt-0.5">
                    Ex: {fam.excitations.join(', ')} nm
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{fam.notes}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Channel Optical Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            Configured Detection Channels ({activeProfile.channels.filter((c) => c.enabled).length}/{activeProfile.channels.length} Enabled)
          </h3>
          <button
            type="button"
            onClick={handleAddChannel}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2.5 py-1 text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> Add Channel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-3 py-2">On</th>
                <th className="px-3 py-2">Channel</th>
                <th className="px-3 py-2">Nominal Excitation (nm)</th>
                <th className="px-3 py-2">Dichroic</th>
                <th className="px-3 py-2">Emission (nm)</th>
                <th className="px-3 py-2">Filter Family</th>
                <th className="px-3 py-2">Exp / Gain / Power</th>
                <th className="px-3 py-2">Optics Mode</th>
                <th className="px-3 py-2">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {activeProfile.channels.map((ch) => (
                <tr
                  key={ch.id}
                  className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                    editingChannel?.id === ch.id ? 'bg-brand-50/50 dark:bg-brand-950/30' : ''
                  }`}
                >
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={ch.enabled}
                      aria-label={`Enable channel ${ch.name}`}
                      onChange={(e) => updateChannel(ch.id, { enabled: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap">
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full mr-2"
                      style={{ backgroundColor: ch.displayColor }}
                    />
                    {ch.name}
                    {ch.simultaneousGroupId && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-200">
                        Sim:{ch.simultaneousGroupId}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono">
                    {ch.excitationBandwidthNm !== null ? (
                      `${ch.excitationCenterNm}/${ch.excitationBandwidthNm}`
                    ) : (
                      <span>
                        {ch.excitationCenterNm}{' '}
                        <span className="text-[10px] text-amber-600 dark:text-amber-400">
                          (narrow-line ~{ch.assumedNarrowLineBandwidthNm} nm)
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{ch.dichroicLabel}</td>
                  <td className="px-3 py-2 font-mono">
                    {ch.emissionCenterNm}/{ch.emissionBandwidthNm}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{ch.filterFamily}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {ch.exposureTimeMs} ms · {ch.detectorGain}x · P={ch.relativeSourcePower}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        ch.isNominal
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {ch.isNominal ? 'Nominal' : 'Measured CSV'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setEditingChannelId(ch.id)}
                      className="text-brand-600 dark:text-brand-400 font-medium hover:underline"
                    >
                      Configure
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Channel Detailed Editor */}
      {editingChannel && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold">Channel Inspector: {editingChannel.name}</h3>
              {editingChannel.hardwareAnnotation && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  Hardware note: {editingChannel.hardwareAnnotation}
                </p>
              )}
            </div>
            {activeProfile.channels.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const remaining = activeProfile.channels.filter((c) => c.id !== editingChannel.id);
                  updateActiveProfile((prev) => ({ ...prev, channels: remaining }));
                  setEditingChannelId(remaining[0]?.id || null);
                }}
                className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove Channel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Channel Name</label>
              <input
                type="text"
                value={editingChannel.name}
                onChange={(e) => updateChannel(editingChannel.id, { name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Excitation Center (nm)</label>
              <input
                type="number"
                value={editingChannel.excitationCenterNm}
                onChange={(e) =>
                  updateChannel(editingChannel.id, { excitationCenterNm: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Excitation BW (nm, blank=narrow-line)</label>
              <input
                type="number"
                placeholder="Unspecified"
                value={editingChannel.excitationBandwidthNm ?? ''}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    excitationBandwidthNm: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Assumed Narrow-Line Width (nm)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={editingChannel.assumedNarrowLineBandwidthNm}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    assumedNarrowLineBandwidthNm: Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Emission Center (nm)</label>
              <input
                type="number"
                value={editingChannel.emissionCenterNm}
                onChange={(e) =>
                  updateChannel(editingChannel.id, { emissionCenterNm: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Emission Bandwidth (nm)</label>
              <input
                type="number"
                min={2}
                value={editingChannel.emissionBandwidthNm}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    emissionBandwidthNm: Math.max(2, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Dichroic Configuration</label>
              <input
                type="text"
                value={editingChannel.dichroicLabel}
                onChange={(e) => updateChannel(editingChannel.id, { dichroicLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Excitation Source Type</label>
              <select
                value={editingChannel.excitationSourceType}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    excitationSourceType: e.target.value as ExcitationSourceType,
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="led-filtered">Filtered LED</option>
                <option value="laser">Laser Line</option>
                <option value="solid-state-narrow-line">Solid-State Narrow Line</option>
                <option value="metal-halide-filtered">Metal Halide / Broadband</option>
                <option value="unspecified">Unspecified</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Relative Source Power</label>
              <input
                type="number"
                step={0.1}
                min={0.05}
                value={editingChannel.relativeSourcePower}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    relativeSourcePower: Math.max(0.05, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Exposure Time (ms)</label>
              <input
                type="number"
                min={1}
                value={editingChannel.exposureTimeMs}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    exposureTimeMs: Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Detector Gain</label>
              <input
                type="number"
                step={0.1}
                min={0.1}
                value={editingChannel.detectorGain}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    detectorGain: Math.max(0.1, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Simultaneous Group ID (blank=sequential)</label>
              <input
                type="text"
                placeholder="e.g. groupA"
                value={editingChannel.simultaneousGroupId || ''}
                onChange={(e) =>
                  updateChannel(editingChannel.id, {
                    simultaneousGroupId: e.target.value.trim() || null,
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              />
            </div>
          </div>

          {/* Measured Transmission & QE Curve CSV Uploaders */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Import Measured Optical Transmission &amp; Detector QE Curves (2-column CSV/TXT: wavelength_nm, transmission_0_to_1)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
              {(
                [
                  ['excitationFilterCurve', 'Excitation Filter'],
                  ['emissionFilterCurve', 'Emission Filter'],
                  ['dichroicExcitationCurve', 'Dichroic (Ex)'],
                  ['dichroicEmissionCurve', 'Dichroic (Em)'],
                  ['detectorQeCurve', 'Detector QE'],
                ] as const
              ).map(([field, label]) => {
                const curve = editingChannel[field];
                return (
                  <div
                    key={field}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 space-y-1.5"
                  >
                    <div className="font-medium">{label}</div>
                    <div className="text-[11px] text-slate-500">
                      {curve ? `Measured (${curve.length} pts)` : 'Nominal / flat assumption'}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-brand-600 dark:text-brand-400 hover:underline cursor-pointer">
                        Upload CSV
                        <input
                          type="file"
                          accept=".csv,.txt,.tsv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleCurveUpload(editingChannel.id, field, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {curve && (
                        <button
                          type="button"
                          onClick={() => updateChannel(editingChannel.id, { [field]: null })}
                          className="text-red-500 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mutually Exclusive Channels */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mutually Exclusive Channels (cannot be used together in the same acquisition round)
            </div>
            <div className="flex flex-wrap gap-2">
              {activeProfile.channels
                .filter((c) => c.id !== editingChannel.id)
                .map((other) => {
                  const checked = editingChannel.mutuallyExclusiveWith.includes(other.id);
                  return (
                    <label
                      key={other.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMutuallyExclusive(editingChannel.id, other.id)}
                      />
                      {other.name}
                    </label>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
