import verifiedSpectraRaw from '@data/fluorophores/verified-spectra.json';
import peakOnlyRaw from '@data/fluorophores/peak-only-records.json';
import manifestRaw from '@data/fluorophores/manifest.json';
import defaultMicroscopeRaw from '@data/microscope-profiles/default-custom-hci.json';
import oncologyTemplatesRaw from '@data/panel-templates/oncology-templates.json';
import type {
  FluorophoreRecord,
  MicroscopeProfile,
  OncologyPanelTemplate,
  PanelMarker,
  WavelengthPoint,
} from '@/types';

export interface SpectralDatasetManifest {
  datasetVersion: string;
  fetchedAt: string;
  verifiedFullSpectraCount: number;
  verifiedOrganicDyeCount: number;
  verifiedFluorescentProteinCount: number;
  verifiedFunctionalProbeCount: number;
  multiStateFluorophoreCount: number;
  peakOnlyReferenceCount: number;
  verifiedSpectraSha256: string;
  sources: Array<{
    name: string;
    url: string;
    api?: string;
    citation?: string;
    license: string;
    redistributionAuthorized: boolean;
  }>;
}

export const SPECTRAL_MANIFEST = manifestRaw as SpectralDatasetManifest;
export const BUNDLED_VERIFIED_FLUOROPHORES = verifiedSpectraRaw as unknown as FluorophoreRecord[];
export const BUNDLED_PEAK_ONLY_FLUOROPHORES = peakOnlyRaw as unknown as FluorophoreRecord[];
export const BUNDLED_ALL_FLUOROPHORES: FluorophoreRecord[] = [
  ...BUNDLED_VERIFIED_FLUOROPHORES,
  ...BUNDLED_PEAK_ONLY_FLUOROPHORES,
].sort((a, b) => a.name.localeCompare(b.name));

export const DEFAULT_MICROSCOPE_PROFILE: MicroscopeProfile =
  defaultMicroscopeRaw as unknown as MicroscopeProfile;

export const ONCOLOGY_TEMPLATES: OncologyPanelTemplate[] =
  oncologyTemplatesRaw as unknown as OncologyPanelTemplate[];

export const SUPPORTED_MICROSCOPE_TEMPLATES: Array<{
  name: string;
  manufacturer: string;
  modality: MicroscopeProfile['modality'];
  note: string;
}> = [
  {
    name: 'Operetta CLS (User-Supplied Config)',
    manufacturer: 'Revvity / PerkinElmer',
    modality: 'high-content-imaging',
    note: 'Blank custom shell — enter verified optical filter/LED specifications from your instrument datasheet.',
  },
  {
    name: 'Opera Phenix / Phenix Plus (User-Supplied Config)',
    manufacturer: 'Revvity / PerkinElmer',
    modality: 'spinning-disk-confocal',
    note: 'Blank custom shell — enter verified laser lines and emission filters from your system configuration.',
  },
  {
    name: 'ImageXpress HCS.AI (User-Supplied Config)',
    manufacturer: 'Molecular Devices',
    modality: 'high-content-imaging',
    note: 'Blank custom shell — enter verified light engine and filter set specifications.',
  },
  {
    name: 'CellInsight CX7 (User-Supplied Config)',
    manufacturer: 'Thermo Fisher Scientific',
    modality: 'high-content-imaging',
    note: 'Blank custom shell — enter verified LED/laser and multiband filter specs.',
  },
  {
    name: 'Nikon CSU-W1 Spinning-Disk (User-Supplied Config)',
    manufacturer: 'Nikon / Yokogawa',
    modality: 'spinning-disk-confocal',
    note: 'Blank custom shell — enter verified laser wavelengths, dichroic quad-band, and emission filters.',
  },
  {
    name: 'Zeiss LSM Confocal (User-Supplied Config)',
    manufacturer: 'Carl Zeiss',
    modality: 'laser-scanning-confocal',
    note: 'Blank custom shell — enter verified laser lines and spectral detector collection windows.',
  },
  {
    name: 'Evident / Olympus Confocal or Widefield',
    manufacturer: 'Evident Scientific',
    modality: 'widefield',
    note: 'Blank custom shell — enter verified filter cube or spectral channel specifications.',
  },
  {
    name: 'Leica STELLARIS / THUNDER (User-Supplied Config)',
    manufacturer: 'Leica Microsystems',
    modality: 'laser-scanning-confocal',
    note: 'Blank custom shell — enter verified WLL excitation lines and HyD detection windows.',
  },
];

export function createUserImportedFluorophore(input: {
  name: string;
  manufacturer: string;
  category: FluorophoreRecord['category'];
  family: string;
  excitationSpectrum: WavelengthPoint[];
  emissionSpectrum: WavelengthPoint[];
  extinctionCoeff: number | null;
  quantumYield: number | null;
  measurementConditions: string;
  sourceDetail: string;
}): FluorophoreRecord {
  const peakOf = (pts: WavelengthPoint[]): number | null => {
    if (!pts.length) return null;
    let best = pts[0];
    for (const p of pts) if (p[1] > best[1]) best = p;
    return Math.round(best[0]);
  };
  const exMax = peakOf(input.excitationSpectrum);
  const emMax = peakOf(input.emissionSpectrum);
  const brightness =
    input.extinctionCoeff && input.quantumYield
      ? Math.round(((input.extinctionCoeff * input.quantumYield) / 1000) * 100) / 100
      : null;
  const id = `user-fl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const stateId = `${id}-default`;

  return {
    id,
    slug: input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: input.name.trim(),
    manufacturer: input.manufacturer.trim() || 'User-supplied',
    category: input.category,
    subcategory: 'user-imported',
    family: input.family.trim() || 'User Custom',
    synonyms: [],
    exMax,
    emMax,
    extinctionCoeff: input.extinctionCoeff,
    quantumYield: input.quantumYield,
    molecularBrightness: brightness,
    lifetimeNs: null,
    pka: null,
    photostability: 'User-supplied experimental spectrum',
    phSensitivity: 'See user measurement conditions',
    fixationCompatible: 'unknown',
    liveCellCompatible: 'unknown',
    conjugationAvailable: 'unknown',
    measurementConditions: input.measurementConditions.trim() || 'User-imported CSV spectrum',
    dataSource: 'User-Imported CSV/TXT',
    sourceDetail: input.sourceDetail.trim() || 'Imported locally in browser',
    sourceUrl: '',
    datasetVersion: 'user-local',
    license: 'User-owned local data (not transmitted externally)',
    dataCompleteness: 'user-imported',
    isSyntheticEstimate: false,
    defaultStateId: stateId,
    states: [
      {
        id: stateId,
        name: 'default',
        exMax,
        emMax,
        extinctionCoeff: input.extinctionCoeff,
        quantumYield: input.quantumYield,
        molecularBrightness: brightness,
        lifetimeNs: null,
        pka: null,
        excitationSpectrumType: 'USER',
        excitationSpectrum: input.excitationSpectrum,
        emissionSpectrum: input.emissionSpectrum,
        measurementConditions: input.measurementConditions.trim() || 'User-imported CSV spectrum',
        spectrumSources: [input.sourceDetail.trim() || 'User CSV import'],
      },
    ],
  };
}

/**
 * Instantiate an editable panel from one of the oncology templates, resolving suggested fluorophores
 * and best enabled channels on the active microscope profile.
 */
export function instantiateTemplateMarkers(
  template: OncologyPanelTemplate,
  allFluorophores: FluorophoreRecord[],
  profile: MicroscopeProfile,
): PanelMarker[] {
  const flByName = new Map(allFluorophores.map((f) => [f.name.toLowerCase(), f]));
  const enabledChannels = profile.channels.filter((c) => c.enabled);

  return template.markers.map((tm, idx) => {
    const fl =
      flByName.get(tm.suggestedFluorophoreName.toLowerCase()) ||
      allFluorophores.find((f) =>
        f.name.toLowerCase().includes(tm.suggestedFluorophoreName.toLowerCase()),
      ) ||
      null;

    // Pick closest emission channel by peak wavelength for initial editable assignment
    let assignedChannelId: string | null = null;
    if (fl && fl.emMax && enabledChannels.length > 0) {
      const sorted = [...enabledChannels].sort(
        (a, b) => Math.abs(a.emissionCenterNm - fl.emMax!) - Math.abs(b.emissionCenterNm - fl.emMax!),
      );
      assignedChannelId = sorted[0]?.id || null;
    }

    return {
      id: `m-${template.id}-${idx}-${Date.now()}`,
      targetProtein: tm.targetProtein,
      pathway: tm.pathway,
      abundance: tm.abundance,
      subcellularLocalization: tm.subcellularLocalization,
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: tm.stainingType === 'functional-probe' ? '' : idx % 2 === 0 ? 'Rabbit' : 'Mouse',
      isotype: tm.stainingType === 'functional-probe' ? '' : 'IgG',
      stainingType: tm.stainingType,
      secondaryAntibody: tm.stainingType === 'indirect-secondary' ? 'Anti-host fluorophore conjugate' : '',
      fluorophoreId: fl?.id || null,
      fluorophoreStateId: fl?.defaultStateId || null,
      assignedChannelId,
      imagingRound: 1,
      assayMode: tm.assayMode,
      fixationMethod: tm.assayMode.includes('fixed') ? '4% PFA' : 'None (Live)',
      permeabilizationMethod: tm.assayMode.includes('fixed') ? '0.1% Triton X-100' : 'None',
      importance: tm.importance,
      lockedFluorophore: tm.targetProtein.toLowerCase().includes('nuclei') || tm.targetProtein.toLowerCase().includes('hoechst'),
      lockedChannel: tm.targetProtein.toLowerCase().includes('nuclei') || tm.targetProtein.toLowerCase().includes('hoechst'),
      estimatedPrimaryIntensity: null,
      stainingEfficiency: 1.0,
      degreeOfLabeling: null,
      autofluorescenceBaseline: 0.05,
      notes: tm.notes,
    };
  });
}

/**
 * Default starter multiplex panel demonstrating real oncology markers AND a classic TRITC / Texas Red
 * spillover conflict ready to inspect and optimize on first launch.
 */
export function createStarterDemoPanel(
  allFluorophores: FluorophoreRecord[],
  profile: MicroscopeProfile,
): PanelMarker[] {
  const byName = (name: string) =>
    allFluorophores.find((f) => f.name.toLowerCase() === name.toLowerCase()) || null;
  const chByName = (name: string) =>
    profile.channels.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id || null;

  const hoechst = byName('Hoechst 33342');
  const af488 = byName('Alexa Fluor 488');
  const af555 = byName('Alexa Fluor 555');
  const texasRed = byName('Texas Red');
  const af647 = byName('Alexa Fluor 647');

  return [
    {
      id: 'starter-nuclei',
      targetProtein: 'Nuclei (DNA)',
      pathway: 'Cell Cycle / Segmentation',
      abundance: 'very-high',
      subcellularLocalization: 'Nucleus',
      antibodyManufacturer: 'Thermo Fisher Scientific',
      catalogNumber: '',
      clone: '',
      hostSpecies: '',
      isotype: '',
      stainingType: 'functional-probe',
      secondaryAntibody: '',
      fluorophoreId: hoechst?.id || null,
      fluorophoreStateId: hoechst?.defaultStateId || null,
      assignedChannelId: chByName('DAPI'),
      imagingRound: 1,
      assayMode: 'fixed-cell',
      fixationMethod: '4% PFA',
      permeabilizationMethod: '0.1% Triton X-100',
      importance: 'essential',
      lockedFluorophore: true,
      lockedChannel: true,
      estimatedPrimaryIntensity: null,
      stainingEfficiency: 1.0,
      degreeOfLabeling: null,
      autofluorescenceBaseline: 0.05,
      notes: 'Locked nuclear segmentation stain',
    },
    {
      id: 'starter-edu',
      targetProtein: 'EdU (S-phase)',
      pathway: 'Cell Cycle',
      abundance: 'high',
      subcellularLocalization: 'Nucleus',
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: 'Rabbit',
      isotype: 'IgG',
      stainingType: 'direct-conjugate',
      secondaryAntibody: '',
      fluorophoreId: af488?.id || null,
      fluorophoreStateId: af488?.defaultStateId || null,
      assignedChannelId: chByName('FITC'),
      imagingRound: 1,
      assayMode: 'fixed-cell',
      fixationMethod: '4% PFA',
      permeabilizationMethod: '0.1% Triton X-100',
      importance: 'essential',
      lockedFluorophore: false,
      lockedChannel: false,
      estimatedPrimaryIntensity: null,
      stainingEfficiency: 1.0,
      degreeOfLabeling: 3,
      autofluorescenceBaseline: 0.08,
      notes: 'S-phase proliferation marker',
    },
    {
      id: 'starter-ph3',
      targetProtein: 'Phospho-Histone H3 (Ser10)',
      pathway: 'Mitosis',
      abundance: 'medium',
      subcellularLocalization: 'Nucleus',
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: 'Rabbit',
      isotype: 'IgG',
      stainingType: 'direct-conjugate',
      secondaryAntibody: '',
      fluorophoreId: af555?.id || null,
      fluorophoreStateId: af555?.defaultStateId || null,
      assignedChannelId: chByName('TRITC'),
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
      notes: 'Note: AF555 in 595/31 TRITC channel has reduced emission collection; try Recommendations/Optimizer.',
    },
    {
      id: 'starter-cc3',
      targetProtein: 'Cleaved Caspase-3',
      pathway: 'Apoptosis',
      abundance: 'low',
      subcellularLocalization: 'Cytoplasm / Nucleus',
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: 'Rabbit',
      isotype: 'IgG',
      stainingType: 'direct-conjugate',
      secondaryAntibody: '',
      fluorophoreId: texasRed?.id || null,
      fluorophoreStateId: texasRed?.defaultStateId || null,
      assignedChannelId: chByName('Texas Red'),
      imagingRound: 1,
      assayMode: 'fixed-cell',
      fixationMethod: '4% PFA',
      permeabilizationMethod: '0.1% Triton X-100',
      importance: 'essential',
      lockedFluorophore: false,
      lockedChannel: false,
      estimatedPrimaryIntensity: null,
      stainingEfficiency: 1.0,
      degreeOfLabeling: 3,
      autofluorescenceBaseline: 0.05,
      notes: 'Low-abundance apoptosis target; evaluate TRITC <-> Texas Red directional spillover vs Cy7.',
    },
    {
      id: 'starter-ki67',
      targetProtein: 'Ki67',
      pathway: 'Proliferation',
      abundance: 'high',
      subcellularLocalization: 'Nucleus',
      antibodyManufacturer: '',
      catalogNumber: '',
      clone: '',
      hostSpecies: 'Mouse',
      isotype: 'IgG1',
      stainingType: 'direct-conjugate',
      secondaryAntibody: '',
      fluorophoreId: af647?.id || null,
      fluorophoreStateId: af647?.defaultStateId || null,
      assignedChannelId: chByName('Cy5'),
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
      autofluorescenceBaseline: 0.03,
      notes: 'Bright far-red proliferation marker',
    },
  ];
}
