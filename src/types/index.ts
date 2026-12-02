export type WavelengthPoint = [number, number]; // [wavelengthNm, normalizedValue]

export type FluorophoreCategory =
  | 'organic-dye'
  | 'fluorescent-protein'
  | 'functional-probe'
  | 'user-custom';

export type DataCompleteness = 'measured-full' | 'peak-only' | 'user-imported';

export type CompatibilityFlag = 'yes' | 'limited' | 'no' | 'unknown';

export type ConjugationAvailability =
  | 'pre-conjugated-and-kit'
  | 'kit-only'
  | 'genetically-encoded'
  | 'none'
  | 'unknown';

export interface FluorophoreState {
  id: string;
  name: string;
  exMax: number | null;
  emMax: number | null;
  extinctionCoeff: number | null; // M^-1 cm^-1
  quantumYield: number | null; // 0..1
  molecularBrightness: number | null; // (EC * QY) / 1000
  lifetimeNs: number | null;
  pka: number | null;
  excitationSpectrumType: 'EX' | 'AB' | 'USER' | null;
  excitationSpectrum: WavelengthPoint[]; // empty if peak-only
  emissionSpectrum: WavelengthPoint[]; // empty if peak-only
  measurementConditions: string;
  spectrumSources: string[];
}

export interface FluorophoreRecord {
  id: string;
  slug: string;
  name: string;
  manufacturer: string;
  category: FluorophoreCategory;
  subcategory: string;
  family: string;
  synonyms: string[];
  exMax: number | null;
  emMax: number | null;
  extinctionCoeff: number | null;
  quantumYield: number | null;
  molecularBrightness: number | null;
  lifetimeNs: number | null;
  pka: number | null;
  photostability: string;
  phSensitivity: string;
  fixationCompatible: CompatibilityFlag;
  liveCellCompatible: CompatibilityFlag;
  conjugationAvailable: ConjugationAvailability;
  measurementConditions: string;
  dataSource: string;
  sourceDetail: string;
  sourceUrl: string;
  datasetVersion: string;
  license: string;
  dataCompleteness: DataCompleteness;
  isSyntheticEstimate: boolean;
  defaultStateId: string;
  states: FluorophoreState[];
}

export type MicroscopeModality =
  | 'high-content-imaging'
  | 'widefield'
  | 'spinning-disk-confocal'
  | 'laser-scanning-confocal'
  | 'custom';

export type ExcitationSourceType =
  | 'led-filtered'
  | 'laser'
  | 'metal-halide-filtered'
  | 'solid-state-narrow-line'
  | 'unspecified';

export interface OpticalChannelConfig {
  id: string;
  name: string;
  displayColor: string;
  enabled: boolean;
  /** Nominal center wavelength of excitation in nm */
  excitationCenterNm: number;
  /** Nominal FWHM bandwidth in nm; null when unspecified in instrument datasheet */
  excitationBandwidthNm: number | null;
  /** Explicit assumption width used ONLY when excitationBandwidthNm is null and no measured curve exists */
  assumedNarrowLineBandwidthNm: number;
  excitationSourceType: ExcitationSourceType;
  laserWavelengthNm: number | null;
  /** Relative source power (default 1.0 = uncalibrated / equal nominal power assumption) */
  relativeSourcePower: number;
  sourcePowerMeasured: boolean;
  /** Optional user-imported measured excitation filter transmission curve (0..1) */
  excitationFilterCurve: WavelengthPoint[] | null;
  /** Nominal dichroic specification string exactly as transcribed (e.g., '411/505/582/669/763' or '414') */
  dichroicLabel: string;
  /** Optional user-imported dichroic excitation reflection / emission transmission curves */
  dichroicExcitationCurve: WavelengthPoint[] | null;
  dichroicEmissionCurve: WavelengthPoint[] | null;
  /** Nominal emission bandpass center wavelength in nm */
  emissionCenterNm: number;
  /** Nominal emission bandpass FWHM in nm */
  emissionBandwidthNm: number;
  /** Optional user-imported measured emission filter transmission curve (0..1) */
  emissionFilterCurve: WavelengthPoint[] | null;
  /** Optional user-imported detector QE curve (0..1) */
  detectorQeCurve: WavelengthPoint[] | null;
  detectorGain: number;
  exposureTimeMs: number;
  /** Optical filter family label (e.g. Main multiband, CFP configuration, Alternate multiband) */
  filterFamily: string;
  /** Acquisition sequence round (1-based) */
  acquisitionRound: number;
  /** Simultaneous excitation group ID; null means sequential standalone channel */
  simultaneousGroupId: string | null;
  /** IDs of channels mutually exclusive with this channel in the same acquisition sequence */
  mutuallyExclusiveWith: string[];
  /** Preserved unresolved hardware annotation (e.g., CFP* / YFP*) */
  hardwareAnnotation: string | null;
  /** True when using nominal bandpass / narrow-line approximation rather than measured curves */
  isNominal: boolean;
}

export interface AttachedSpecSheet {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  dataUrl: string;
}

export interface MicroscopeProfile {
  id: string;
  name: string;
  modality: MicroscopeModality;
  manufacturer: string;
  model: string;
  description: string;
  isDefault: boolean;
  isNominalConfiguration: boolean;
  filterFamilies: Array<{
    name: string;
    excitations: string[];
    notes: string;
  }>;
  hardwareNotes: string[];
  channels: OpticalChannelConfig[];
  attachedSpecSheet: AttachedSpecSheet | null;
  createdAt: string;
  updatedAt: string;
}

export interface SpectralEngineOptions {
  /** Sampling step in nm for aligned numerical integration (default 1 nm) */
  stepNm: number;
  /** Default assumed narrow-line FWHM when excitation bandwidth is missing (default 4 nm) */
  defaultNarrowLineWidthNm: number;
  /** Include molecular brightness (EC * QY / 1000) when available for both dyes */
  useMolecularBrightness: boolean;
  /** Include exposure time and detector gain scaling */
  useAcquisitionScaling: boolean;
  /** Minimum primary signal threshold below which spillover is flagged undefined */
  detectionThreshold: number;
  /** Simultaneous excitation mode (uses simultaneousGroupId on channels) */
  enableSimultaneousGroups: boolean;
}

export interface ChannelDyeCalculation {
  fluorophoreId: string;
  fluorophoreName: string;
  stateId: string;
  channelId: string;
  channelName: string;
  /** Integral of normalized excitation spectrum * illumination * excitation-path transmission */
  excitationEfficiency: number;
  /** Fraction of total emission collected through detection-path * detector QE (0..1) */
  emissionCollectionEfficiency: number;
  /** Detector-weighted emission collection (equals emissionCollectionEfficiency when QE curve absent, flagged) */
  detectorWeightedEmission: number;
  /** Combined excitation * emission efficiency */
  combinedEfficiency: number;
  /** Molecular brightness (EC * QY / 1000) if verified EC & QY present, else null */
  relativeMolecularBrightness: number | null;
  /** Relative predicted detector signal (explicitly relative, NOT absolute photons) */
  predictedRelativeSignal: number;
  /** Fraction of fluorophore excitation spectrum outside measured wavelength range */
  excitationRangeWarning: string | null;
  /** Fraction of fluorophore emission spectrum outside measured wavelength range */
  emissionRangeWarning: string | null;
  /** Explicit assumptions used in this calculation */
  assumptions: string[];
  /** True when fluorophore has full measured spectra */
  isQuantitativeValid: boolean;
}

export interface SpilloverThresholds {
  lowMax: number; // default 1%
  reviewMax: number; // default 5%
  moderateMax: number; // default 10%
  highMax: number; // default 20%
}

export type SpilloverSeverity = 'low' | 'review' | 'moderate' | 'high' | 'very-high' | 'undefined';

export interface SpilloverCell {
  donorFluorophoreId: string;
  donorName: string;
  donorPrimaryChannelId: string;
  receiverChannelId: string;
  receiverChannelName: string;
  isPrimary: boolean;
  /** 100 * signal(i, j) / signal(i, primary); preserved above 100%, null when undefined */
  spilloverPercent: number | null;
  predictedSignal: number;
  primarySignal: number;
  excitationEfficiency: number;
  emissionCollectionEfficiency: number;
  severity: SpilloverSeverity;
  isUndefinedPrimary: boolean;
  exceeds100Percent: boolean;
  explanation: string;
}

export interface SpilloverMatrixResult {
  channels: OpticalChannelConfig[];
  rows: Array<{
    fluorophoreId: string;
    fluorophoreName: string;
    stateId: string;
    primaryChannelId: string;
    primaryChannelName: string;
    primarySignal: number;
    primaryUndefined: boolean;
    cells: SpilloverCell[];
  }>;
  thresholds: SpilloverThresholds;
  assumptions: string[];
  conflicts: Array<{
    severity: SpilloverSeverity;
    donorFluorophoreId: string;
    donorName: string;
    donorPrimaryChannelId: string;
    receiverChannelId: string;
    receiverChannelName: string;
    spilloverPercent: number | null;
    cause: string;
  }>;
}

export type TargetAbundance = 'very-low' | 'low' | 'medium' | 'high' | 'very-high';

export type AssayMode = 'fixed-cell' | 'live-cell' | 'organoid-live' | 'organoid-fixed';

export type StainingType = 'direct-conjugate' | 'indirect-secondary' | 'functional-probe' | 'fluorescent-protein';

export interface PanelMarker {
  id: string;
  targetProtein: string;
  pathway: string;
  abundance: TargetAbundance;
  subcellularLocalization: string;
  antibodyManufacturer: string;
  catalogNumber: string;
  clone: string;
  hostSpecies: string;
  isotype: string;
  stainingType: StainingType;
  secondaryAntibody: string;
  fluorophoreId: string | null;
  fluorophoreStateId: string | null;
  assignedChannelId: string | null;
  imagingRound: number;
  assayMode: AssayMode;
  fixationMethod: string;
  permeabilizationMethod: string;
  importance: 'essential' | 'high' | 'standard' | 'optional';
  lockedFluorophore: boolean;
  lockedChannel: boolean;
  /** Biological contamination parameters */
  estimatedPrimaryIntensity: number | null; // null = use abundance scenario multipliers
  stainingEfficiency: number; // 0.1 .. 2.0 (default 1.0)
  degreeOfLabeling: number | null; // optional DOL
  autofluorescenceBaseline: number; // relative baseline in channel
  notes: string;
}

export interface BiologicalContaminationCell {
  donorMarkerId: string;
  donorTarget: string;
  donorFluorophoreName: string;
  receiverMarkerId: string;
  receiverTarget: string;
  receiverChannelId: string;
  receiverChannelName: string;
  donorContaminatingSignal: number;
  receiverIntendedSignal: number;
  /** Percent of receiver's true intended marker signal */
  contaminationPercentOfTarget: number | null;
  riskLevel: 'low' | 'moderate' | 'high' | 'critical';
  colocalizationImpact: string;
  scenario: 'low' | 'medium' | 'high' | 'user-specified';
}

export interface BiologicalContaminationSummary {
  markerId: string;
  targetProtein: string;
  channelId: string;
  channelName: string;
  intendedSignal: number;
  totalContaminationSignal: number;
  autofluorescenceSignal: number;
  totalContaminationPercent: number | null;
  expectedSignalToBackground: number | null;
  falsePositiveRisk: 'low' | 'moderate' | 'high' | 'critical';
  colocalizationWarning: string | null;
  donors: BiologicalContaminationCell[];
  isPredictedEstimate: true;
}

export interface PanelIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category:
    | 'channel-conflict'
    | 'unavailable-channel'
    | 'mutually-exclusive'
    | 'excitation-efficiency'
    | 'emission-collection'
    | 'spectral-spillover'
    | 'biological-contamination'
    | 'indirect-cross-reactivity'
    | 'fixation-live-compatibility'
    | 'data-completeness'
    | 'hardware-annotation';
  markerIds: string[];
  channelIds: string[];
  title: string;
  detail: string;
}

export type CompatibilityStatus =
  | 'compatible-under-assumptions'
  | 'potentially-compatible'
  | 'inefficient-excitation'
  | 'inefficient-emission'
  | 'high-multiplex-interference'
  | 'insufficient-spectral-info';

export interface FluorophoreCompatibilityScore {
  fluorophoreId: string;
  fluorophoreName: string;
  stateId: string;
  recommendedChannelId: string | null;
  recommendedChannelName: string | null;
  alternativeChannels: Array<{
    channelId: string;
    channelName: string;
    combinedEfficiency: number;
    predictedRelativeSignal: number;
  }>;
  excitationEfficiency: number;
  emissionCollectionEfficiency: number;
  combinedRelativeScore: number;
  predictedBrightness: number | null;
  maxSpilloverRiskPercent: number | null;
  status: CompatibilityStatus;
  confidence: 'high' | 'moderate' | 'low' | 'insufficient';
  notes: string[];
}

export type OptimizationPriority =
  | 'max-spectral-separation'
  | 'max-brightness'
  | 'low-abundance-detection'
  | 'quantitative-colocalization'
  | 'live-cell-compatibility'
  | 'max-multiplex-capacity'
  | 'lowest-cost';

export interface AlternativeDyeRecommendation {
  markerId: string;
  targetProtein: string;
  currentFluorophoreId: string | null;
  currentFluorophoreName: string;
  recommendedFluorophoreId: string;
  recommendedFluorophoreName: string;
  recommendedChannelId: string;
  recommendedChannelName: string;
  conjugationStatus: ConjugationAvailability;
  excitationEfficiency: number;
  emissionCollectionEfficiency: number;
  predictedBrightness: number | null;
  maxPanelSpilloverPercent: number;
  score: number;
  rationale: string;
}

export interface OptimizedPanelCandidate {
  rank: number;
  markers: PanelMarker[];
  totalScore: number;
  scoreBreakdown: {
    detectionEfficiency: number;
    predictedBrightness: number;
    signalToBackground: number;
    spilloverPenalty: number;
    biologicalContaminationPenalty: number;
    channelConflictPenalty: number;
    weakMarkerRiskPenalty: number;
    assayCompatibilityScore: number;
  };
  maxSpilloverPercent: number;
  meanCombinedEfficiency: number;
  conflictCount: number;
  searchMethod: string;
  isProvenGlobalOptimum: boolean;
  summary: string;
}

export interface AntibodyInventoryItem {
  id: string;
  productName: string;
  target: string;
  clone: string;
  host: string;
  isotype: string;
  fluorophore: string;
  catalogNumber: string;
  manufacturer: string;
  validatedSpecies: string;
  validatedApplications: string;
  manufacturerUrl: string;
  verificationDate: string;
  unitPriceUsd: number | null;
  notes: string;
}

export interface CalibrationControlRow {
  controlName: string;
  isUnstained: boolean;
  fluorophoreName: string;
  primaryChannelName: string;
  intensitiesByChannel: Record<string, number>;
  saturatedChannels: string[];
}

export interface CalibrationProfile {
  id: string;
  name: string;
  instrumentName: string;
  microscopeProfileId: string;
  objective: string;
  acquisitionDate: string;
  exposureSummary: string;
  gainSummary: string;
  plateFormat: '96-well' | '384-well' | 'generic';
  sourceFileName: string;
  channels: string[];
  fluorophores: string[];
  unstainedBaseline: Record<string, number>;
  /** Empirical spillover matrix (rows=fluorophores, cols=channels), in percent relative to primary */
  empiricalSpilloverMatrix: number[][];
  /** Normalized mixing matrix M (rows=channels, cols=fluorophores) for unmixing */
  mixingMatrix: number[][];
  residuals: number[][];
  warnings: string[];
  createdAt: string;
}

export interface UnmixingResult {
  channels: string[];
  fluorophores: string[];
  conditionNumber: number;
  matrixRank: number;
  expectedRank: number;
  isWellConditioned: boolean;
  warnings: string[];
  originalRows: Record<string, number>[];
  correctedRows: Record<string, number>[];
  residualRmsPerRow: number[];
}

export interface OncologyPanelTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  workflowCaveats: string[];
  markers: Array<{
    targetProtein: string;
    pathway: string;
    abundance: TargetAbundance;
    subcellularLocalization: string;
    stainingType: StainingType;
    assayMode: AssayMode;
    suggestedFluorophoreName: string;
    importance: 'essential' | 'high' | 'standard' | 'optional';
    notes: string;
  }>;
}

export interface SpectraLabProject {
  id: string;
  name: string;
  description: string;
  microscopeProfileId: string;
  markers: PanelMarker[];
  selectedViewerFluorophoreIds: string[];
  engineOptions: SpectralEngineOptions;
  spilloverThresholds: SpilloverThresholds;
  optimizationPriority: OptimizationPriority;
  createdAt: string;
  updatedAt: string;
  schemaVersion: string;
}
