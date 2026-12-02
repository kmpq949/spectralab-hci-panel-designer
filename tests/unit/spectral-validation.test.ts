import { describe, expect, it } from 'vitest';
import {
  calculateDyeInChannel,
  calculateEmissionCollectionEfficiency,
  calculatePairwiseSpectralOverlap,
  calculateSingleChannelExcitationEfficiency,
  DEFAULT_ENGINE_OPTIONS,
  integrateTrapezoid,
  parseSpectrumCsv,
  scoreFluorophoreCompatibility,
} from '@/spectral-engine';
import {
  calculateBiologicalContamination,
  calculateDirectionalSpilloverMatrix,
  DEFAULT_SPILLOVER_THRESHOLDS,
  evaluatePanelConflicts,
} from '@/spillover';
import {
  optimizeMultiplexPanel,
  recommendAlternativeFluorophores,
} from '@/panel-optimizer';
import {
  buildEmpiricalCalibrationProfile,
  parseCalibrationFile,
} from '@/calibration';
import {
  analyzeMixingMatrixConditioning,
  solveNnls,
  unmixObservations,
} from '@/unmixing';
import {
  BUNDLED_ALL_FLUOROPHORES,
  BUNDLED_PEAK_ONLY_FLUOROPHORES,
  BUNDLED_VERIFIED_FLUOROPHORES,
  DEFAULT_MICROSCOPE_PROFILE,
} from '@/fluorophore-library/catalog';
import type {
  FluorophoreRecord,
  MicroscopeProfile,
  OpticalChannelConfig,
  PanelMarker,
  WavelengthPoint,
} from '@/types';

/** Helper: construct an exact analytical boxcar spectrum [start, end] with value 1.0 */
function makeBoxSpectrum(start: number, end: number, pad = 20): WavelengthPoint[] {
  return [
    [start - pad, 0],
    [start - 1e-4, 0],
    [start, 1.0],
    [end, 1.0],
    [end + 1e-4, 0],
    [end + pad, 0],
  ];
}

/** Helper: construct an analytical triangular spectrum centered at peak with half-width hw */
function makeTriangleSpectrum(peak: number, hw: number): WavelengthPoint[] {
  const pts: WavelengthPoint[] = [];
  for (let w = peak - hw; w <= peak + hw; w += 1) {
    pts.push([w, Math.max(0, 1 - Math.abs(w - peak) / hw)]);
  }
  return pts;
}

function makeSyntheticFluorophore(
  id: string,
  name: string,
  ex: WavelengthPoint[],
  em: WavelengthPoint[],
  opts?: {
    ec?: number | null;
    qy?: number | null;
    completeness?: FluorophoreRecord['dataCompleteness'];
    states?: FluorophoreRecord['states'];
  },
): FluorophoreRecord {
  const ec = opts?.ec === undefined ? 100000 : opts.ec;
  const qy = opts?.qy === undefined ? 0.5 : opts.qy;
  const mb = ec !== null && qy !== null ? (ec * qy) / 1000 : null;
  const defaultState = {
    id: `${id}-s0`,
    name: 'default',
    exMax: ex.length ? Math.round(ex.reduce((a, b) => (b[1] > a[1] ? b : a))[0]) : null,
    emMax: em.length ? Math.round(em.reduce((a, b) => (b[1] > a[1] ? b : a))[0]) : null,
    extinctionCoeff: ec,
    quantumYield: qy,
    molecularBrightness: mb,
    lifetimeNs: null,
    pka: null,
    excitationSpectrumType: 'EX' as const,
    excitationSpectrum: ex,
    emissionSpectrum: em,
    measurementConditions: 'Synthetic unit-test fixture',
    spectrumSources: ['Analytical unit test'],
  };
  return {
    id,
    slug: id,
    name,
    manufacturer: 'Test',
    category: 'organic-dye',
    subcategory: 'test',
    family: 'Test',
    synonyms: [],
    exMax: defaultState.exMax,
    emMax: defaultState.emMax,
    extinctionCoeff: ec,
    quantumYield: qy,
    molecularBrightness: mb,
    lifetimeNs: null,
    pka: null,
    photostability: 'test',
    phSensitivity: 'test',
    fixationCompatible: 'yes',
    liveCellCompatible: 'yes',
    conjugationAvailable: 'pre-conjugated-and-kit',
    measurementConditions: 'Test',
    dataSource: 'Unit Test Fixture',
    sourceDetail: 'Analytical reference',
    sourceUrl: '',
    datasetVersion: 'test',
    license: 'test',
    dataCompleteness: opts?.completeness ?? 'measured-full',
    isSyntheticEstimate: false,
    defaultStateId: opts?.states?.[0]?.id ?? defaultState.id,
    states: opts?.states ?? (opts?.completeness === 'peak-only' ? [] : [defaultState]),
  };
}

function makeTestChannel(
  id: string,
  name: string,
  exCenter: number,
  exBw: number | null,
  emCenter: number,
  emBw: number,
  overrides?: Partial<OpticalChannelConfig>,
): OpticalChannelConfig {
  return {
    id,
    name,
    displayColor: '#3b82f6',
    enabled: true,
    excitationCenterNm: exCenter,
    excitationBandwidthNm: exBw,
    assumedNarrowLineBandwidthNm: 4,
    excitationSourceType: exBw === null ? 'solid-state-narrow-line' : 'led-filtered',
    laserWavelengthNm: exBw === null ? exCenter : null,
    relativeSourcePower: 1.0,
    sourcePowerMeasured: true,
    excitationFilterCurve: null,
    dichroicLabel: 'test',
    dichroicExcitationCurve: null,
    dichroicEmissionCurve: null,
    emissionCenterNm: emCenter,
    emissionBandwidthNm: emBw,
    emissionFilterCurve: null,
    detectorQeCurve: null,
    detectorGain: 1.0,
    exposureTimeMs: 100,
    filterFamily: 'Test',
    acquisitionRound: 1,
    simultaneousGroupId: null,
    mutuallyExclusiveWith: [],
    hardwareAnnotation: null,
    isNominal: true,
    ...overrides,
  };
}

function makeTestProfile(channels: OpticalChannelConfig[]): MicroscopeProfile {
  return {
    id: 'test-scope',
    name: 'Test Microscope',
    modality: 'custom',
    manufacturer: 'Test',
    model: 'Test',
    description: 'Analytical fixture',
    isDefault: false,
    isNominalConfiguration: true,
    filterFamilies: [],
    hardwareNotes: [],
    channels,
    attachedSpecSheet: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

describe('SpectraLab Scientific Calculation & Validation Suite', () => {
  it('verifies bundled FPbase dataset integrity and separation from peak-only records', () => {
    expect(BUNDLED_VERIFIED_FLUOROPHORES.length).toBeGreaterThanOrEqual(140);
    expect(BUNDLED_PEAK_ONLY_FLUOROPHORES.length).toBeGreaterThanOrEqual(5);
    for (const fl of BUNDLED_VERIFIED_FLUOROPHORES) {
      expect(fl.dataCompleteness).toBe('measured-full');
      expect(fl.isSyntheticEstimate).toBe(false);
      expect(fl.states.length).toBeGreaterThanOrEqual(1);
      expect(fl.states[0].excitationSpectrum.length).toBeGreaterThanOrEqual(15);
      expect(fl.states[0].emissionSpectrum.length).toBeGreaterThanOrEqual(15);
    }
    for (const po of BUNDLED_PEAK_ONLY_FLUOROPHORES) {
      expect(po.dataCompleteness).toBe('peak-only');
      expect(po.states.length).toBe(0);
    }
  });

  it('verifies transcribed default Custom HCI microscope configuration exact specs', () => {
    expect(DEFAULT_MICROSCOPE_PROFILE.name).toBe('Custom HCI — 7 Channel / 8 Fluorophore Configuration');
    expect(DEFAULT_MICROSCOPE_PROFILE.channels).toHaveLength(8);
    const byName = new Map(DEFAULT_MICROSCOPE_PROFILE.channels.map((c) => [c.name, c]));
    expect(byName.get('DAPI')).toMatchObject({ excitationCenterNm: 386, excitationBandwidthNm: 42, emissionCenterNm: 442, emissionBandwidthNm: 42, dichroicLabel: '411/505/582/669/763' });
    expect(byName.get('CFP*')).toMatchObject({ excitationCenterNm: 389, excitationBandwidthNm: 38, emissionCenterNm: 483, emissionBandwidthNm: 32, dichroicLabel: '414' });
    expect(byName.get('FITC')).toMatchObject({ excitationCenterNm: 486, excitationBandwidthNm: 14, emissionCenterNm: 520, emissionBandwidthNm: 28 });
    expect(byName.get('YFP*')).toMatchObject({ excitationCenterNm: 509, excitationBandwidthNm: null, emissionCenterNm: 542, emissionBandwidthNm: 20, dichroicLabel: '459/526/596' });
    expect(byName.get('TRITC')).toMatchObject({ excitationCenterNm: 551, excitationBandwidthNm: 21, emissionCenterNm: 595, emissionBandwidthNm: 31 });
    expect(byName.get('Texas Red')).toMatchObject({ excitationCenterNm: 578, excitationBandwidthNm: null, emissionCenterNm: 624, emissionBandwidthNm: 40, dichroicLabel: '459/526/596' });
    expect(byName.get('Cy5')).toMatchObject({ excitationCenterNm: 638, excitationBandwidthNm: 14, emissionCenterNm: 680, emissionBandwidthNm: 30 });
    expect(byName.get('Cy7')).toMatchObject({ excitationCenterNm: 739, excitationBandwidthNm: 28, emissionCenterNm: 794, emissionBandwidthNm: 32 });
    // Unresolved hardware asterisks preserved
    expect(byName.get('CFP*')?.hardwareAnnotation).toContain('asterisk');
    expect(byName.get('YFP*')?.hardwareAnnotation).toContain('asterisk');
  });

  it('01. Reference analytical integral check: exact area of triangle & boxcar spectra', () => {
    const tri = makeTriangleSpectrum(520, 20); // Base 40, height 1 -> analytical area = 20.0
    expect(integrateTrapezoid(tri)).toBeCloseTo(20.0, 5);
    const ch = makeTestChannel('c1', 'Ch1', 480, 20, 520, 20);
    // Exact integral of triangle (peak 520, hw 20) over [510, 530]:
    // 2 * integral_0^10 (1 - u/20) du = 2 * [10 - 100/40] = 15 -> fraction = 15 / 20 = 0.75
    const emRes = calculateEmissionCollectionEfficiency(tri, ch, DEFAULT_ENGINE_OPTIONS);
    expect(emRes.opticalCollectionEfficiency).toBeCloseTo(0.75, 4);
  });

  it('02. Perfect spectral separation yields 0% directional spillover', () => {
    const chA = makeTestChannel('chA', 'Blue', 400, 20, 450, 30);
    const chB = makeTestChannel('chB', 'FarRed', 650, 20, 700, 30);
    const profile = makeTestProfile([chA, chB]);
    const dyeA = makeSyntheticFluorophore('dA', 'DyeA', makeTriangleSpectrum(400, 15), makeTriangleSpectrum(450, 20));
    const dyeB = makeSyntheticFluorophore('dB', 'DyeB', makeTriangleSpectrum(650, 15), makeTriangleSpectrum(700, 20));

    const matrix = calculateDirectionalSpilloverMatrix(
      [
        { fluorophore: dyeA, primaryChannelId: 'chA' },
        { fluorophore: dyeB, primaryChannelId: 'chB' },
      ],
      profile,
    );
    expect(matrix.rows[0].cells[0].spilloverPercent).toBeCloseTo(100, 4);
    expect(matrix.rows[0].cells[1].spilloverPercent).toBe(0);
    expect(matrix.rows[1].cells[0].spilloverPercent).toBe(0);
    expect(matrix.rows[1].cells[1].spilloverPercent).toBeCloseTo(100, 4);
    expect(calculatePairwiseSpectralOverlap(dyeA.states[0].emissionSpectrum, dyeB.states[0].emissionSpectrum)).toBe(0);
  });

  it('03. Identical fluorophore spectra yield 100% overlap and identical channel spillover', () => {
    const chA = makeTestChannel('chA', 'ChA', 500, 20, 530, 30);
    const chB = makeTestChannel('chB', 'ChB', 500, 20, 530, 30);
    const profile = makeTestProfile([chA, chB]);
    const specEx = makeTriangleSpectrum(500, 25);
    const specEm = makeTriangleSpectrum(530, 25);
    const dye1 = makeSyntheticFluorophore('d1', 'Identical1', specEx, specEm);
    const dye2 = makeSyntheticFluorophore('d2', 'Identical2', specEx, specEm);

    expect(calculatePairwiseSpectralOverlap(specEm, specEm)).toBeCloseTo(1.0, 5);
    const matrix = calculateDirectionalSpilloverMatrix(
      [
        { fluorophore: dye1, primaryChannelId: 'chA' },
        { fluorophore: dye2, primaryChannelId: 'chB' },
      ],
      profile,
    );
    expect(matrix.rows[0].cells[1].spilloverPercent).toBeCloseTo(100, 4);
    expect(matrix.rows[1].cells[0].spilloverPercent).toBeCloseTo(100, 4);
  });

  it('04. Partial excitation overlap produces intermediate excitation efficiency', () => {
    const ch = makeTestChannel('c1', 'Ex500', 500, 20, 550, 30); // [490, 510]
    // Boxcar excitation [500, 520] covers exactly half of [490, 510] -> efficiency ≈ 0.50
    const ex = makeBoxSpectrum(500, 520);
    const res = calculateSingleChannelExcitationEfficiency(ex, ch, DEFAULT_ENGINE_OPTIONS);
    expect(res.efficiency).toBeCloseTo(0.5, 2);
  });

  it('05. Partial emission overlap yields exact fractional collection', () => {
    const ch = makeTestChannel('c1', 'Em550', 480, 20, 550, 20); // [540, 560]
    const em = makeBoxSpectrum(530, 570); // width 40, filter width 20 -> 0.50
    const res = calculateEmissionCollectionEfficiency(em, ch, DEFAULT_ENGINE_OPTIONS);
    expect(res.opticalCollectionEfficiency).toBeCloseTo(0.5, 2);
  });

  it('06. High emission overlap with negligible cross-excitation yields ~0% spillover in sequential mode', () => {
    const ch1 = makeTestChannel('c1', 'Ch1', 400, 20, 530, 30);
    const ch2 = makeTestChannel('c2', 'Ch2', 500, 20, 540, 30);
    const profile = makeTestProfile([ch1, ch2]);
    // Dye1 excites ONLY around 400 nm (zero at 500 nm), emits broadly around 535 nm (overlapping Ch2!)
    const dye1 = makeSyntheticFluorophore('stokes', 'LargeStokes', makeTriangleSpectrum(400, 15), makeTriangleSpectrum(535, 30));
    const matrix = calculateDirectionalSpilloverMatrix(
      [{ fluorophore: dye1, primaryChannelId: 'c1' }],
      profile,
      { ...DEFAULT_ENGINE_OPTIONS, enableSimultaneousGroups: false },
    );
    expect(matrix.rows[0].cells[1].emissionCollectionEfficiency).toBeGreaterThan(0.5);
    expect(matrix.rows[0].cells[1].excitationEfficiency).toBe(0);
    expect(matrix.rows[0].cells[1].spilloverPercent).toBe(0);
  });

  it('07. Asymmetric directional spectral spillover (Donor A -> B != Donor B -> A)', () => {
    const af488 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Alexa Fluor 488')!;
    const af568 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Alexa Fluor 568')!;
    const fitc = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'FITC')!;
    const tritc = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'TRITC')!;
    expect(af488).toBeDefined();
    expect(af568).toBeDefined();

    const matrix = calculateDirectionalSpilloverMatrix(
      [
        { fluorophore: af488, primaryChannelId: fitc.id },
        { fluorophore: af568, primaryChannelId: tritc.id },
      ],
      DEFAULT_MICROSCOPE_PROFILE,
    );
    const af488IntoTritc = matrix.rows[0].cells.find((c) => c.receiverChannelId === tritc.id)!.spilloverPercent!;
    const af568IntoFitc = matrix.rows[1].cells.find((c) => c.receiverChannelId === fitc.id)!.spilloverPercent!;
    // Asymmetric directional spillover
    expect(af488IntoTritc).not.toBeCloseTo(af568IntoFitc, 2);
  });

  it('08. Zero primary-channel detection flags spillover as undefined (never NaN or Infinity)', () => {
    const chUV = makeTestChannel('uv', 'UV', 360, 20, 420, 30);
    const chRed = makeTestChannel('red', 'Red', 640, 20, 680, 30);
    const profile = makeTestProfile([chUV, chRed]);
    const redDye = makeSyntheticFluorophore('red', 'RedDye', makeTriangleSpectrum(640, 20), makeTriangleSpectrum(680, 25));

    // Misassign RedDye to UV primary channel -> primary signal is 0
    const matrix = calculateDirectionalSpilloverMatrix(
      [{ fluorophore: redDye, primaryChannelId: 'uv' }],
      profile,
    );
    expect(matrix.rows[0].primaryUndefined).toBe(true);
    expect(matrix.rows[0].cells[0].spilloverPercent).toBeNull();
    expect(matrix.rows[0].cells[1].spilloverPercent).toBeNull();
    expect(matrix.rows[0].cells[1].severity).toBe('undefined');
  });

  it('09. Spillover above 100% is preserved without clipping when unintended channel detects dye more strongly', () => {
    const chWeak = makeTestChannel('weak', 'TailCh', 490, 20, 565, 20);
    const chStrong = makeTestChannel('strong', 'PeakCh', 490, 20, 520, 30);
    const profile = makeTestProfile([chWeak, chStrong]);
    const greenDye = makeSyntheticFluorophore('g', 'GreenDye', makeTriangleSpectrum(490, 25), makeTriangleSpectrum(520, 60));

    // Assign TailCh as primary even though PeakCh collects far more emission
    const matrix = calculateDirectionalSpilloverMatrix(
      [{ fluorophore: greenDye, primaryChannelId: 'weak' }],
      profile,
    );
    const cellStrong = matrix.rows[0].cells.find((c) => c.receiverChannelId === 'strong')!;
    expect(cellStrong.spilloverPercent!).toBeGreaterThan(100);
    expect(cellStrong.exceeds100Percent).toBe(true);
  });

  it('10. Unequal fluorophore brightness impacts biological contamination while canceling within a single dye spillover row', () => {
    const ch1 = makeTestChannel('c1', 'Ch1', 500, 20, 530, 30);
    const ch2 = makeTestChannel('c2', 'Ch2', 520, 20, 560, 30);
    const profile = makeTestProfile([ch1, ch2]);
    const brightDonor = makeSyntheticFluorophore('bright', 'BrightDye', makeTriangleSpectrum(500, 40), makeTriangleSpectrum(530, 50), { ec: 200000, qy: 0.9 }); // brightness 180
    const dimReceiver = makeSyntheticFluorophore('dim', 'DimDye', makeTriangleSpectrum(520, 30), makeTriangleSpectrum(560, 30), { ec: 20000, qy: 0.1 }); // brightness 2

    const flMap = new Map([
      [brightDonor.id, brightDonor],
      [dimReceiver.id, dimReceiver],
    ]);
    const markers: PanelMarker[] = [
      {
        id: 'm1', targetProtein: 'BrightTarget', pathway: '', abundance: 'medium', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: 'Rabbit', isotype: 'IgG',
        stainingType: 'direct-conjugate', secondaryAntibody: '', fluorophoreId: brightDonor.id, fluorophoreStateId: null,
        assignedChannelId: 'c1', imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '', permeabilizationMethod: '',
        importance: 'high', lockedFluorophore: false, lockedChannel: false, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0, notes: '',
      },
      {
        id: 'm2', targetProtein: 'DimTarget', pathway: '', abundance: 'medium', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: 'Rabbit', isotype: 'IgG',
        stainingType: 'direct-conjugate', secondaryAntibody: '', fluorophoreId: dimReceiver.id, fluorophoreStateId: null,
        assignedChannelId: 'c2', imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '', permeabilizationMethod: '',
        importance: 'high', lockedFluorophore: false, lockedChannel: false, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0, notes: '',
      },
    ];

    const contam = calculateBiologicalContamination(markers, flMap, profile);
    const dimSummary = contam.find((c) => c.markerId === 'm2')!;
    const brightSummary = contam.find((c) => c.markerId === 'm1')!;
    // Bright donor bleeding into dim receiver produces vastly higher % contamination than vice versa
    expect(dimSummary.totalContaminationPercent!).toBeGreaterThan((brightSummary.totalContaminationPercent ?? 0) * 10);
  });

  it('11. Unequal exposure times scale directional spillover proportionally across channels', () => {
    const ch1 = makeTestChannel('c1', 'Ch1', 500, 20, 530, 30, { exposureTimeMs: 100 });
    const ch2Short = makeTestChannel('c2', 'Ch2', 515, 20, 550, 30, { exposureTimeMs: 100 });
    const ch2Long = makeTestChannel('c2', 'Ch2', 515, 20, 550, 30, { exposureTimeMs: 500 });
    const dye = makeSyntheticFluorophore('d', 'Dye', makeTriangleSpectrum(500, 40), makeTriangleSpectrum(530, 50));

    const mShort = calculateDirectionalSpilloverMatrix([{ fluorophore: dye, primaryChannelId: 'c1' }], makeTestProfile([ch1, ch2Short]));
    const mLong = calculateDirectionalSpilloverMatrix([{ fluorophore: dye, primaryChannelId: 'c1' }], makeTestProfile([ch1, ch2Long]));
    const spShort = mShort.rows[0].cells[1].spilloverPercent!;
    const spLong = mLong.rows[0].cells[1].spilloverPercent!;
    expect(spLong / spShort).toBeCloseTo(5.0, 4);
  });

  it('12. Unknown excitation bandwidths use labeled narrow-line approximation without inventing manufacturer data', () => {
    const yfpCh = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'YFP*')!;
    const mVenus = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'mVenus')!;
    const calc = calculateDyeInChannel(mVenus, yfpCh, DEFAULT_MICROSCOPE_PROFILE.channels, DEFAULT_ENGINE_OPTIONS);
    expect(calc.excitationEfficiency).toBeGreaterThan(0.5);
    expect(calc.assumptions.some((a) => a.includes('narrow-line approximation'))).toBe(true);
  });

  it('13. Missing spectra (peak-only) are excluded from validated quantitative calculations', () => {
    const peakOnly = BUNDLED_PEAK_ONLY_FLUOROPHORES[0];
    const compat = scoreFluorophoreCompatibility(peakOnly, DEFAULT_MICROSCOPE_PROFILE);
    expect(compat.status).toBe('insufficient-spectral-info');
    expect(compat.confidence).toBe('insufficient');
    expect(compat.combinedRelativeScore).toBe(0);
  });

  it('14. Missing detector QE curve is explicitly flagged while custom QE curve alters weighted collection', () => {
    const em = makeBoxSpectrum(500, 600);
    const chNoQe = makeTestChannel('c1', 'NoQE', 480, 20, 550, 100);
    const chHalfQe = makeTestChannel('c2', 'HalfQE', 480, 20, 550, 100, {
      detectorQeCurve: [[450, 0.5], [650, 0.5]],
    });
    const r1 = calculateEmissionCollectionEfficiency(em, chNoQe);
    const r2 = calculateEmissionCollectionEfficiency(em, chHalfQe);
    expect(r1.assumptions.some((a) => a.includes('Detector quantum efficiency'))).toBe(true);
    expect(r2.detectorWeightedEfficiency).toBeCloseTo(r1.detectorWeightedEfficiency * 0.5, 4);
  });

  it('15. Simultaneous vs sequential excitation changes cross-excitation spillover as expected', () => {
    const ch1 = makeTestChannel('c1', 'Ch1', 400, 20, 530, 30, { simultaneousGroupId: 'grpA' });
    const ch2 = makeTestChannel('c2', 'Ch2', 500, 20, 540, 30, { simultaneousGroupId: 'grpA' });
    const profile = makeTestProfile([ch1, ch2]);
    const dye1 = makeSyntheticFluorophore('d1', 'UVExcitedGreenEm', makeTriangleSpectrum(400, 15), makeTriangleSpectrum(535, 30));

    const seq = calculateDirectionalSpilloverMatrix(
      [{ fluorophore: dye1, primaryChannelId: 'c1' }],
      profile,
      { ...DEFAULT_ENGINE_OPTIONS, enableSimultaneousGroups: false },
    );
    const sim = calculateDirectionalSpilloverMatrix(
      [{ fluorophore: dye1, primaryChannelId: 'c1' }],
      profile,
      { ...DEFAULT_ENGINE_OPTIONS, enableSimultaneousGroups: true },
    );
    expect(seq.rows[0].cells[1].spilloverPercent).toBe(0);
    expect(sim.rows[0].cells[1].spilloverPercent!).toBeGreaterThan(50);
  });

  it('16. Multiple fluorophore spectral states (photoconvertible Dendra2 Green vs Red) produce distinct channel profiles', () => {
    const dendra2 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Dendra2')!;
    expect(dendra2).toBeDefined();
    expect(dendra2.states.length).toBeGreaterThanOrEqual(2);
    const greenState = dendra2.states[0];
    const redState = dendra2.states[1];
    const fitc = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'FITC')!;
    const tritc = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'TRITC')!;

    const greenInFitc = calculateDyeInChannel(dendra2, fitc, DEFAULT_MICROSCOPE_PROFILE.channels, DEFAULT_ENGINE_OPTIONS, greenState.id);
    const redInTritc = calculateDyeInChannel(dendra2, tritc, DEFAULT_MICROSCOPE_PROFILE.channels, DEFAULT_ENGINE_OPTIONS, redState.id);
    const greenInTritc = calculateDyeInChannel(dendra2, tritc, DEFAULT_MICROSCOPE_PROFILE.channels, DEFAULT_ENGINE_OPTIONS, greenState.id);

    expect(greenInFitc.combinedEfficiency).toBeGreaterThan(greenInTritc.combinedEfficiency);
    expect(redInTritc.combinedEfficiency).toBeGreaterThan(greenInTritc.combinedEfficiency);
  });

  it('17. Panel conflict engine catches invalid configs AND does NOT flag same-host direct conjugates', () => {
    const af488 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Alexa Fluor 488')!;
    const af647 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Alexa Fluor 647')!;
    const fitc = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'FITC')!;
    const cy5 = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'Cy5')!;
    const flMap = new Map(BUNDLED_ALL_FLUOROPHORES.map((f) => [f.id, f]));

    // Two direct conjugates both from Rabbit -> MUST NOT flag duplicate host species!
    const directRabbitMarkers: PanelMarker[] = [
      {
        id: 'd1', targetProtein: 'Ki67', pathway: '', abundance: 'high', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: 'Rabbit', isotype: 'IgG',
        stainingType: 'direct-conjugate', secondaryAntibody: '', fluorophoreId: af488.id, fluorophoreStateId: null,
        assignedChannelId: fitc.id, imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '4% PFA', permeabilizationMethod: '',
        importance: 'high', lockedFluorophore: false, lockedChannel: false, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0.05, notes: '',
      },
      {
        id: 'd2', targetProtein: 'pH3', pathway: '', abundance: 'medium', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: 'Rabbit', isotype: 'IgG',
        stainingType: 'direct-conjugate', secondaryAntibody: '', fluorophoreId: af647.id, fluorophoreStateId: null,
        assignedChannelId: cy5.id, imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '4% PFA', permeabilizationMethod: '',
        importance: 'high', lockedFluorophore: false, lockedChannel: false, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0.05, notes: '',
      },
    ];
    const directEval = evaluatePanelConflicts(directRabbitMarkers, flMap, DEFAULT_MICROSCOPE_PROFILE);
    expect(directEval.issues.filter((i) => i.category === 'indirect-cross-reactivity')).toHaveLength(0);

    // Switch both to indirect-secondary -> MUST flag duplicate host species!
    const indirectRabbitMarkers = directRabbitMarkers.map((m) => ({
      ...m,
      stainingType: 'indirect-secondary' as const,
      assignedChannelId: fitc.id, // also trigger duplicate channel conflict
    }));
    const indirectEval = evaluatePanelConflicts(indirectRabbitMarkers, flMap, DEFAULT_MICROSCOPE_PROFILE);
    expect(indirectEval.issues.some((i) => i.category === 'indirect-cross-reactivity' && i.severity === 'error')).toBe(true);
    expect(indirectEval.issues.some((i) => i.category === 'channel-conflict' && i.severity === 'error')).toBe(true);
  });

  it('18. Locked channel & fluorophore constraints are strictly preserved during automatic optimization', () => {
    const hoechst = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Hoechst 33342')!;
    const af555 = BUNDLED_VERIFIED_FLUOROPHORES.find((f) => f.name === 'Alexa Fluor 555')!;
    const dapiCh = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'DAPI')!;
    const tritcCh = DEFAULT_MICROSCOPE_PROFILE.channels.find((c) => c.name === 'TRITC')!;

    const markers: PanelMarker[] = [
      {
        id: 'lock1', targetProtein: 'Nuclei', pathway: '', abundance: 'very-high', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: '', isotype: '',
        stainingType: 'functional-probe', secondaryAntibody: '', fluorophoreId: hoechst.id, fluorophoreStateId: hoechst.defaultStateId,
        assignedChannelId: dapiCh.id, imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '', permeabilizationMethod: '',
        importance: 'essential', lockedFluorophore: true, lockedChannel: true, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0.05, notes: '',
      },
      {
        id: 'opt1', targetProtein: 'pH3', pathway: '', abundance: 'low', subcellularLocalization: 'Nucleus',
        antibodyManufacturer: '', catalogNumber: '', clone: '', hostSpecies: 'Rabbit', isotype: 'IgG',
        stainingType: 'direct-conjugate', secondaryAntibody: '', fluorophoreId: af555.id, fluorophoreStateId: af555.defaultStateId,
        assignedChannelId: tritcCh.id, imagingRound: 1, assayMode: 'fixed-cell', fixationMethod: '', permeabilizationMethod: '',
        importance: 'essential', lockedFluorophore: false, lockedChannel: false, estimatedPrimaryIntensity: null,
        stainingEfficiency: 1, degreeOfLabeling: null, autofluorescenceBaseline: 0.05, notes: '',
      },
    ];

    const candidates = optimizeMultiplexPanel(
      markers,
      BUNDLED_ALL_FLUOROPHORES,
      DEFAULT_MICROSCOPE_PROFILE,
      { priority: 'max-spectral-separation', topK: 5, thresholds: DEFAULT_SPILLOVER_THRESHOLDS },
    );
    expect(candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of candidates) {
      const lockedM = c.markers.find((m) => m.id === 'lock1')!;
      expect(lockedM.fluorophoreId).toBe(hoechst.id);
      expect(lockedM.assignedChannelId).toBe(dapiCh.id);
      expect(c.isProvenGlobalOptimum).toBe(false);
    }

    const recs = recommendAlternativeFluorophores(
      'opt1',
      markers,
      BUNDLED_ALL_FLUOROPHORES,
      DEFAULT_MICROSCOPE_PROFILE,
    );
    expect(recs.length).toBeGreaterThan(0);
    // Never recommends a disabled channel
    const enabledSet = new Set(DEFAULT_MICROSCOPE_PROFILE.channels.filter((c) => c.enabled).map((c) => c.id));
    for (const r of recs) {
      expect(enabledSet.has(r.recommendedChannelId)).toBe(true);
    }
  });

  it('19. Rank-deficient unmixing matrices are flagged, while synthetic well-conditioned single-stain controls unmix accurately', () => {
    // Rank-deficient matrix: col 2 = col 1
    const singularM = [
      [1.0, 1.0],
      [0.2, 0.2],
    ];
    const singularDiag = analyzeMixingMatrixConditioning(singularM);
    expect(singularDiag.isRankDeficient).toBe(true);
    expect(singularDiag.rank).toBe(1);
    expect(singularDiag.warnings.length).toBeGreaterThan(0);

    // Synthetic Harmony-style single-stain calibration table with known 15% and 8% spillover + 50 autofluorescence
    const harmonyTxt = [
      '[Data]',
      'Well\tControl\tCh1\tCh2',
      'A01\tUnstained\t50\t40',
      'A02\tUnstained\t50\t40',
      'B01\tDyeA\t1050\t190',
      'B02\tDyeA\t2050\t340',
      'C01\tDyeB\t130\t1040',
      'C02\tDyeB\t210\t2040',
    ].join('\n');

    const parsed = parseCalibrationFile(harmonyTxt);
    expect(parsed.format).toBe('harmony-txt');
    const cal = buildEmpiricalCalibrationProfile(parsed, {
      name: 'Synthetic Validation Plate',
      instrumentName: 'Test HCI',
      microscopeProfileId: 'test',
      objective: '20x',
      acquisitionDate: '2026-12-01',
      exposureSummary: '100ms',
      gainSummary: '1x',
      plateFormat: '96-well',
      sourceFileName: 'synthetic.txt',
    });

    // DyeA -> Ch2 should be (190-39)/(1050-51) ≈ 15.0%; DyeB -> Ch1 ≈ 8.0%
    expect(cal.empiricalSpilloverMatrix[0][1]).toBeCloseTo(15.0, 0);
    expect(cal.empiricalSpilloverMatrix[1][0]).toBeCloseTo(8.0, 0);

    // Validate NNLS unmixing against an independent mixed observation: true DyeA=500, true DyeB=800
    const obsMixed = {
      Ch1: cal.unstainedBaseline['Ch1'] + 500 * 1.0 + 800 * 0.08,
      Ch2: cal.unstainedBaseline['Ch2'] + 500 * 0.15 + 800 * 1.0,
    };
    const unmixed = unmixObservations(
      [obsMixed],
      cal.channels,
      cal.fluorophores,
      cal.mixingMatrix,
      cal.unstainedBaseline,
      'nnls',
    );
    expect(unmixed.isWellConditioned).toBe(true);
    expect(unmixed.correctedRows[0]['DyeA']).toBeCloseTo(500, 0);
    expect(unmixed.correctedRows[0]['DyeB']).toBeCloseTo(800, 0);

    // Direct NNLS check enforcing non-negativity
    const nnls = solveNnls([[1, 0], [0, 1]], [-10, 50]);
    expect(nnls.x[0]).toBe(0);
    expect(nnls.x[1]).toBeCloseTo(50, 4);
  });

  it('20. CSV spectrum parser handles 3-column percentage spectra with explicit normalization log', () => {
    const csv = `wavelength,ex,em\n480,50,10\n490,100,40\n500,40,100\n510,5,60\n`;
    const parsed = parseSpectrumCsv(csv);
    expect(parsed.mode).toBe('ex-em-pair');
    expect(parsed.curve1).toHaveLength(4);
    expect(parsed.curve2).toHaveLength(4);
    expect(parsed.curve1[1][1]).toBeCloseTo(1.0, 4);
    expect(parsed.notes.length).toBeGreaterThan(0);
  });
});
