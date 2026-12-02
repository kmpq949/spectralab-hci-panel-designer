import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Database,
  Download,
  FlaskConical,
  Grid3X3,
  LayoutDashboard,
  Layers,
  Microscope,
  Moon,
  Package,
  Search,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  BUNDLED_ALL_FLUOROPHORES,
  createStarterDemoPanel,
  DEFAULT_MICROSCOPE_PROFILE,
  SPECTRAL_MANIFEST,
} from '@/fluorophore-library/catalog';
import { DEFAULT_ENGINE_OPTIONS } from '@/spectral-engine';
import {
  calculateBiologicalContamination,
  DEFAULT_SPILLOVER_THRESHOLDS,
  evaluatePanelConflicts,
} from '@/spillover';
import {
  computePanelSpilloverMatrix,
  recommendAlternativeFluorophores,
} from '@/panel-optimizer';
import {
  idbDelete,
  idbGetAll,
  idbPut,
  type FullWorkspaceSnapshot,
} from '@/storage/indexedDb';
import { DashboardView, DocumentationView } from '@/components/DashboardAndDocs';
import { MicroscopeProfilesView } from '@/microscope-profiles/MicroscopeProfilesView';
import { FluorophoreLibraryView } from '@/fluorophore-library/FluorophoreLibraryView';
import { SpectraViewerView } from '@/spectra-viewer/SpectraViewerView';
import { PanelDesignerView } from '@/panel-designer/PanelDesignerView';
import { SpilloverAnalyzerView } from '@/spillover/SpilloverAnalyzerView';
import { PanelOptimizerView } from '@/panel-optimizer/PanelOptimizerView';
import {
  AntibodyFinderView,
  LabInventoryView,
} from '@/antibody-inventory/AntibodyFinderAndInventoryView';
import {
  EmpiricalCalibrationView,
  SpectralUnmixingView,
} from '@/calibration/CalibrationAndUnmixingView';
import { ExportCenterView } from '@/reporting/ExportCenterView';
import type {
  AntibodyInventoryItem,
  CalibrationProfile,
  FluorophoreRecord,
  MicroscopeProfile,
  OptimizationPriority,
  PanelMarker,
  SpectralEngineOptions,
  SpectraLabProject,
  SpilloverThresholds,
} from '@/types';
import type { PanelReportPayload } from '@/reporting';

type NavTabId =
  | 'dashboard'
  | 'microscope'
  | 'library'
  | 'spectra-viewer'
  | 'panel-designer'
  | 'spillover'
  | 'optimizer'
  | 'antibody-finder'
  | 'inventory'
  | 'calibration'
  | 'unmixing'
  | 'export'
  | 'docs';

const NAV_ITEMS: Array<{ id: NavTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'microscope', label: 'Microscope Profiles', icon: Microscope },
  { id: 'library', label: 'Fluorophore Library', icon: Database },
  { id: 'spectra-viewer', label: 'Spectra Viewer', icon: Activity },
  { id: 'panel-designer', label: 'Panel Designer', icon: Layers },
  { id: 'spillover', label: 'Spillover Analyzer', icon: Grid3X3 },
  { id: 'optimizer', label: 'Panel Optimizer', icon: Sparkles },
  { id: 'antibody-finder', label: 'Antibody Finder', icon: Search },
  { id: 'inventory', label: 'Laboratory Inventory', icon: Package },
  { id: 'calibration', label: 'Empirical Calibration', icon: FlaskConical },
  { id: 'unmixing', label: 'Spectral Correction', icon: Sliders },
  { id: 'export', label: 'Export Center', icon: Download },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
];

const WORKFLOW_STEPS: Array<{ label: string; tab: NavTabId }> = [
  { label: '1. Microscope', tab: 'microscope' },
  { label: '2. Markers', tab: 'panel-designer' },
  { label: '3. Fluorophores', tab: 'library' },
  { label: '4. Spectra', tab: 'spectra-viewer' },
  { label: '5. Conflicts', tab: 'spillover' },
  { label: '6. Optimize', tab: 'optimizer' },
  { label: '7. Controls', tab: 'calibration' },
  { label: '8. Export', tab: 'export' },
];

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');

  const [profiles, setProfiles] = useState<MicroscopeProfile[]>([DEFAULT_MICROSCOPE_PROFILE]);
  const [activeProfileId, setActiveProfileId] = useState<string>(DEFAULT_MICROSCOPE_PROFILE.id);

  const [customFluorophores, setCustomFluorophores] = useState<FluorophoreRecord[]>([]);
  const allFluorophores = useMemo(
    () =>
      [...BUNDLED_ALL_FLUOROPHORES, ...customFluorophores].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [customFluorophores],
  );
  const flMap = useMemo(() => new Map(allFluorophores.map((f) => [f.id, f])), [allFluorophores]);

  const [projectName, setProjectName] = useState<string>('Oncology Cell Cycle & Apoptosis — Custom HCI');
  const [markers, setMarkers] = useState<PanelMarker[]>(() =>
    createStarterDemoPanel(BUNDLED_ALL_FLUOROPHORES, DEFAULT_MICROSCOPE_PROFILE),
  );
  const [selectedViewerFluorophoreIds, setSelectedViewerFluorophoreIds] = useState<string[]>(() => {
    const names = ['Hoechst 33342', 'Alexa Fluor 488', 'Alexa Fluor 555', 'Texas Red', 'Alexa Fluor 647'];
    return names
      .map((n) => BUNDLED_ALL_FLUOROPHORES.find((f) => f.name.toLowerCase() === n.toLowerCase())?.id)
      .filter((id): id is string => Boolean(id));
  });

  const [engineOptions, setEngineOptions] = useState<SpectralEngineOptions>(DEFAULT_ENGINE_OPTIONS);
  const [thresholds, setThresholds] = useState<SpilloverThresholds>(DEFAULT_SPILLOVER_THRESHOLDS);
  const [priority, setPriority] = useState<OptimizationPriority>('max-spectral-separation');

  const [inventory, setInventory] = useState<AntibodyInventoryItem[]>([]);
  const [calibrations, setCalibrations] = useState<CalibrationProfile[]>([]);
  const [savedProjects, setSavedProjects] = useState<SpectraLabProject[]>([]);

  // Apply Tailwind dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Hydrate persisted user data from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [storedProfiles, storedDyes, storedInv, storedCals, storedProjs] = await Promise.all([
        idbGetAll<MicroscopeProfile>('microscopeProfiles'),
        idbGetAll<FluorophoreRecord>('customFluorophores'),
        idbGetAll<AntibodyInventoryItem>('antibodyInventory'),
        idbGetAll<CalibrationProfile>('calibrations'),
        idbGetAll<SpectraLabProject>('projects'),
      ]);
      if (!mounted) return;
      if (storedProfiles.length > 0) {
        const merged = [
          DEFAULT_MICROSCOPE_PROFILE,
          ...storedProfiles.filter((p) => p.id !== DEFAULT_MICROSCOPE_PROFILE.id),
        ];
        // If user customized the default profile, keep their version
        const customDef = storedProfiles.find((p) => p.id === DEFAULT_MICROSCOPE_PROFILE.id);
        if (customDef) merged[0] = customDef;
        setProfiles(merged);
      }
      if (storedDyes.length > 0) setCustomFluorophores(storedDyes);
      if (storedInv.length > 0) setInventory(storedInv);
      if (storedCals.length > 0) setCalibrations(storedCals);
      if (storedProjs.length > 0) {
        setSavedProjects(storedProjs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId],
  );

  const handleSaveProfile = useCallback((updated: MicroscopeProfile) => {
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [...prev, updated];
    });
    void idbPut('microscopeProfiles', updated);
  }, []);

  const handleDeleteProfile = useCallback(
    (id: string) => {
      if (id === DEFAULT_MICROSCOPE_PROFILE.id) return;
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      if (activeProfileId === id) setActiveProfileId(DEFAULT_MICROSCOPE_PROFILE.id);
      void idbDelete('microscopeProfiles', id);
    },
    [activeProfileId],
  );

  const handleImportFluorophore = useCallback((record: FluorophoreRecord) => {
    setCustomFluorophores((prev) => [...prev, record]);
    void idbPut('customFluorophores', record);
  }, []);

  const handleSaveInventoryItem = useCallback((item: AntibodyInventoryItem) => {
    setInventory((prev) => [...prev.filter((x) => x.id !== item.id), item]);
    void idbPut('antibodyInventory', item);
  }, []);

  const handleDeleteInventoryItem = useCallback((id: string) => {
    setInventory((prev) => prev.filter((x) => x.id !== id));
    void idbDelete('antibodyInventory', id);
  }, []);

  const handleSaveCalibration = useCallback((cal: CalibrationProfile) => {
    setCalibrations((prev) => [cal, ...prev.filter((c) => c.id !== cal.id)]);
    void idbPut('calibrations', cal);
  }, []);

  const handleDeleteCalibration = useCallback((id: string) => {
    setCalibrations((prev) => prev.filter((c) => c.id !== id));
    void idbDelete('calibrations', id);
  }, []);

  const handleSaveProjectToIdb = useCallback(
    async (name: string) => {
      const now = new Date().toISOString();
      const proj: SpectraLabProject = {
        id: `proj-${Date.now()}`,
        name: name.trim() || 'Untitled Panel',
        description: `Panel on ${activeProfile.name}`,
        microscopeProfileId: activeProfile.id,
        markers,
        selectedViewerFluorophoreIds,
        engineOptions,
        spilloverThresholds: thresholds,
        optimizationPriority: priority,
        createdAt: now,
        updatedAt: now,
        schemaVersion: '0.1.0',
      };
      await idbPut('projects', proj);
      setSavedProjects((prev) => [proj, ...prev]);
    },
    [
      activeProfile,
      markers,
      selectedViewerFluorophoreIds,
      engineOptions,
      thresholds,
      priority,
    ],
  );

  const handleLoadProjectFromIdb = useCallback(
    (proj: SpectraLabProject) => {
      setProjectName(proj.name);
      setMarkers(proj.markers);
      if (profiles.some((p) => p.id === proj.microscopeProfileId)) {
        setActiveProfileId(proj.microscopeProfileId);
      }
      setSelectedViewerFluorophoreIds(proj.selectedViewerFluorophoreIds || []);
      if (proj.engineOptions) setEngineOptions(proj.engineOptions);
      if (proj.spilloverThresholds) setThresholds(proj.spilloverThresholds);
      if (proj.optimizationPriority) setPriority(proj.optimizationPriority);
    },
    [profiles],
  );

  const handleDeleteProjectFromIdb = useCallback(async (id: string) => {
    await idbDelete('projects', id);
    setSavedProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const buildReportPayload = useCallback((): PanelReportPayload => {
    const evalRes = evaluatePanelConflicts(markers, flMap, activeProfile, engineOptions, thresholds);
    const spMatrix = computePanelSpilloverMatrix(
      markers,
      flMap,
      activeProfile,
      engineOptions,
      thresholds,
    );
    const contam = calculateBiologicalContamination(markers, flMap, activeProfile, engineOptions);
    const recs = markers
      .filter((m) => !m.lockedFluorophore)
      .flatMap((m) =>
        recommendAlternativeFluorophores(
          m.id,
          markers,
          allFluorophores,
          activeProfile,
          engineOptions,
          { inventory, topK: 2 },
        ),
      );
    return {
      projectName,
      generatedAt: new Date().toISOString(),
      datasetVersion: SPECTRAL_MANIFEST.datasetVersion,
      profile: activeProfile,
      markers,
      fluorophoreMap: flMap,
      engineOptions,
      spilloverMatrix: spMatrix.rows.length > 0 ? spMatrix : null,
      contamination: contam,
      issues: evalRes.issues,
      recommendations: recs,
      calibration: calibrations[0] || null,
    };
  }, [
    projectName,
    activeProfile,
    markers,
    flMap,
    allFluorophores,
    engineOptions,
    thresholds,
    inventory,
    calibrations,
  ]);

  const buildWorkspaceSnapshot = useCallback((): FullWorkspaceSnapshot => {
    const now = new Date().toISOString();
    return {
      schemaVersion: '0.1.0',
      exportedAt: now,
      project: {
        id: `snap-${Date.now()}`,
        name: projectName,
        description: `Exported from SpectraLab v0.1.0`,
        microscopeProfileId: activeProfile.id,
        markers,
        selectedViewerFluorophoreIds,
        engineOptions,
        spilloverThresholds: thresholds,
        optimizationPriority: priority,
        createdAt: now,
        updatedAt: now,
        schemaVersion: '0.1.0',
      },
      microscopeProfile: activeProfile,
      customFluorophores,
      antibodyInventory: inventory,
      calibrations,
    };
  }, [
    projectName,
    activeProfile,
    markers,
    selectedViewerFluorophoreIds,
    engineOptions,
    thresholds,
    priority,
    customFluorophores,
    inventory,
    calibrations,
  ]);

  const handleImportWorkspaceSnapshot = useCallback(
    async (snap: FullWorkspaceSnapshot) => {
      handleSaveProfile(snap.microscopeProfile);
      setActiveProfileId(snap.microscopeProfile.id);
      for (const fl of snap.customFluorophores) {
        await idbPut('customFluorophores', fl);
      }
      if (snap.customFluorophores.length > 0) {
        setCustomFluorophores((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          snap.customFluorophores.forEach((x) => map.set(x.id, x));
          return Array.from(map.values());
        });
      }
      for (const item of snap.antibodyInventory) {
        await idbPut('antibodyInventory', item);
      }
      if (snap.antibodyInventory.length > 0) setInventory(snap.antibodyInventory);
      for (const cal of snap.calibrations) {
        await idbPut('calibrations', cal);
      }
      if (snap.calibrations.length > 0) setCalibrations(snap.calibrations);
      handleLoadProjectFromIdb(snap.project);
    },
    [handleSaveProfile, handleLoadProjectFromIdb],
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar with RUO Designation & Workflow Ribbon */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur no-print">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
              SL
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight">SpectraLab</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  v0.1.0
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">
                  Research Use Only
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Active Instrument: <strong className="text-slate-700 dark:text-slate-200">{activeProfile.name}</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden xl:flex items-center gap-1 text-[11px] bg-slate-100 dark:bg-slate-800/80 rounded-lg p-1">
              {WORKFLOW_STEPS.map((step) => (
                <button
                  key={step.tab}
                  type="button"
                  onClick={() => setActiveTab(step.tab)}
                  className={`px-2 py-1 rounded-md font-medium transition ${
                    activeTab === step.tab
                      ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {step.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle dark mode"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="flex-1 flex min-h-0">
        {/* Sidebar Navigation */}
        <aside className="w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 hidden md:flex flex-col justify-between no-print">
          <nav aria-label="Primary Navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 space-y-1">
            <div>100% Local Browser Engine</div>
            <div>Zero Telemetry · IndexedDB</div>
            <div>FPbase Open Data (CC BY-SA 4.0)</div>
          </div>
        </aside>

        {/* Mobile Nav Bar */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex overflow-x-auto px-2 py-1.5 gap-1 no-print">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Active View Content */}
        <main className="flex-1 p-4 sm:p-6 pb-20 md:pb-8 overflow-y-auto min-w-0">
          {activeTab === 'dashboard' && (
            <DashboardView
              profile={activeProfile}
              fluorophores={allFluorophores}
              markers={markers}
              engineOptions={engineOptions}
              thresholds={thresholds}
              onNavigate={(tab) => setActiveTab(tab as NavTabId)}
              onResetStarterPanel={() => {
                setMarkers(createStarterDemoPanel(allFluorophores, activeProfile));
                setActiveTab('panel-designer');
              }}
            />
          )}

          {activeTab === 'microscope' && (
            <MicroscopeProfilesView
              profiles={profiles}
              activeProfileId={activeProfile.id}
              onSelectProfile={setActiveProfileId}
              onSaveProfile={handleSaveProfile}
              onDeleteProfile={handleDeleteProfile}
            />
          )}

          {activeTab === 'library' && (
            <FluorophoreLibraryView
              fluorophores={allFluorophores}
              profile={activeProfile}
              engineOptions={engineOptions}
              onImportFluorophore={handleImportFluorophore}
              onInspectInViewer={(flId) => {
                setSelectedViewerFluorophoreIds((prev) =>
                  prev.includes(flId) ? prev : [...prev, flId],
                );
                setActiveTab('spectra-viewer');
              }}
              onAddToPanel={(flId, recChannelId) => {
                const fl = flMap.get(flId);
                if (!fl) return;
                setMarkers((prev) => [
                  ...prev,
                  {
                    id: `m-lib-${Date.now()}`,
                    targetProtein: `New Target (${fl.name})`,
                    pathway: 'Custom',
                    abundance: 'medium',
                    subcellularLocalization: 'Cytoplasm',
                    antibodyManufacturer: '',
                    catalogNumber: '',
                    clone: '',
                    hostSpecies: 'Rabbit',
                    isotype: 'IgG',
                    stainingType:
                      fl.category === 'fluorescent-protein'
                        ? 'fluorescent-protein'
                        : fl.category === 'functional-probe'
                          ? 'functional-probe'
                          : 'direct-conjugate',
                    secondaryAntibody: '',
                    fluorophoreId: fl.id,
                    fluorophoreStateId: fl.defaultStateId,
                    assignedChannelId: recChannelId,
                    imagingRound: 1,
                    assayMode: 'fixed-cell',
                    fixationMethod: '4% PFA',
                    permeabilizationMethod: '0.1% Triton X-100',
                    importance: 'standard',
                    lockedFluorophore: false,
                    lockedChannel: false,
                    estimatedPrimaryIntensity: null,
                    stainingEfficiency: 1.0,
                    degreeOfLabeling: 3,
                    autofluorescenceBaseline: 0.05,
                    notes: 'Added from Fluorophore Compatibility Browser',
                  },
                ]);
                setActiveTab('panel-designer');
              }}
            />
          )}

          {activeTab === 'spectra-viewer' && (
            <SpectraViewerView
              fluorophores={allFluorophores}
              selectedFluorophoreIds={selectedViewerFluorophoreIds}
              onChangeSelectedIds={setSelectedViewerFluorophoreIds}
              profiles={profiles}
              activeProfile={activeProfile}
              onSelectProfile={setActiveProfileId}
              engineOptions={engineOptions}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'panel-designer' && (
            <PanelDesignerView
              markers={markers}
              onChangeMarkers={setMarkers}
              fluorophores={allFluorophores}
              profile={activeProfile}
              engineOptions={engineOptions}
              thresholds={thresholds}
              inventory={inventory}
              onOpenOptimizer={() => setActiveTab('optimizer')}
              onSyncPanelToViewer={() => {
                const ids = Array.from(
                  new Set(
                    markers
                      .map((m) => m.fluorophoreId)
                      .filter((id): id is string => {
                        if (!id) return false;
                        const fl = flMap.get(id);
                        return Boolean(fl && fl.dataCompleteness !== 'peak-only');
                      }),
                  ),
                );
                setSelectedViewerFluorophoreIds(ids);
                setActiveTab('spectra-viewer');
              }}
            />
          )}

          {activeTab === 'spillover' && (
            <SpilloverAnalyzerView
              markers={markers}
              fluorophores={allFluorophores}
              profile={activeProfile}
              engineOptions={engineOptions}
              onChangeEngineOptions={setEngineOptions}
              thresholds={thresholds}
              onChangeThresholds={setThresholds}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'optimizer' && (
            <PanelOptimizerView
              markers={markers}
              fluorophores={allFluorophores}
              profile={activeProfile}
              engineOptions={engineOptions}
              thresholds={thresholds}
              inventory={inventory}
              priority={priority}
              onChangePriority={setPriority}
              onApplyOptimizedMarkers={(nextMarkers) => {
                setMarkers(nextMarkers);
                setActiveTab('panel-designer');
              }}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'antibody-finder' && <AntibodyFinderView inventory={inventory} />}

          {activeTab === 'inventory' && (
            <LabInventoryView
              inventory={inventory}
              onSaveItem={handleSaveInventoryItem}
              onDeleteItem={handleDeleteInventoryItem}
            />
          )}

          {activeTab === 'calibration' && (
            <EmpiricalCalibrationView
              profile={activeProfile}
              calibrations={calibrations}
              onSaveCalibration={handleSaveCalibration}
              onDeleteCalibration={handleDeleteCalibration}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'unmixing' && <SpectralUnmixingView calibrations={calibrations} />}

          {activeTab === 'export' && (
            <ExportCenterView
              projectName={projectName}
              onChangeProjectName={setProjectName}
              savedProjects={savedProjects}
              onSaveProjectToIdb={handleSaveProjectToIdb}
              onLoadProjectFromIdb={handleLoadProjectFromIdb}
              onDeleteProjectFromIdb={handleDeleteProjectFromIdb}
              buildReportPayload={buildReportPayload}
              buildWorkspaceSnapshot={buildWorkspaceSnapshot}
              onImportWorkspaceSnapshot={handleImportWorkspaceSnapshot}
            />
          )}

          {activeTab === 'docs' && <DocumentationView />}
        </main>
      </div>
    </div>
  );
};

export default App;
