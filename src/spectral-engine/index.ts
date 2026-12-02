import type {
  ChannelDyeCalculation,
  FluorophoreCompatibilityScore,
  FluorophoreRecord,
  FluorophoreState,
  MicroscopeProfile,
  OpticalChannelConfig,
  SpectralEngineOptions,
  WavelengthPoint,
} from '@/types';

export const DEFAULT_ENGINE_OPTIONS: SpectralEngineOptions = {
  stepNm: 1,
  defaultNarrowLineWidthNm: 4,
  useMolecularBrightness: true,
  useAcquisitionScaling: true,
  detectionThreshold: 1e-6,
  enableSimultaneousGroups: false,
};

/**
 * Retrieve the active spectral state of a fluorophore (or null for peak-only records).
 */
export function getFluorophoreState(
  fluorophore: FluorophoreRecord,
  stateId?: string | null,
): FluorophoreState | null {
  if (!fluorophore.states || fluorophore.states.length === 0) {
    return null;
  }
  if (stateId) {
    const found = fluorophore.states.find((s) => s.id === stateId);
    if (found) return found;
  }
  return (
    fluorophore.states.find((s) => s.id === fluorophore.defaultStateId) ||
    fluorophore.states[0] ||
    null
  );
}

/**
 * Linear interpolation within the measured wavelength domain ONLY.
 * Strictly returns 0 outside [minWave, maxWave] — never extrapolates.
 */
export function interpolateSpectrumStrict(
  points: WavelengthPoint[],
  wavelengthNm: number,
): number {
  if (!points || points.length === 0) return 0;
  const n = points.length;
  if (wavelengthNm < points[0][0] || wavelengthNm > points[n - 1][0]) {
    return 0;
  }
  if (wavelengthNm === points[0][0]) return points[0][1];
  if (wavelengthNm === points[n - 1][0]) return points[n - 1][1];

  // Binary search for bracketing interval
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] <= wavelengthNm) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const [x0, y0] = points[lo];
  const [x1, y1] = points[hi];
  if (x1 === x0) return y0;
  const t = (wavelengthNm - x0) / (x1 - x0);
  return Math.max(0, y0 + t * (y1 - y0));
}

/**
 * Peak-normalize a spectrum to [0, 1] without mutating the original array.
 */
export function peakNormalize(points: WavelengthPoint[]): WavelengthPoint[] {
  if (!points.length) return [];
  let maxVal = 0;
  for (const [, v] of points) {
    if (v > maxVal) maxVal = v;
  }
  if (maxVal <= 0) return points.map(([w]) => [w, 0]);
  return points.map(([w, v]) => [w, v / maxVal]);
}

/**
 * Trapezoidal numerical integration over (x, y) pairs.
 */
export function integrateTrapezoid(points: WavelengthPoint[]): number {
  if (points.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    if (dx <= 0) continue;
    sum += 0.5 * (points[i - 1][1] + points[i][1]) * dx;
  }
  return sum;
}

/**
 * Area-normalize a spectrum so that integral(f(lambda) dlambda) = 1.
 */
export function areaNormalize(points: WavelengthPoint[]): WavelengthPoint[] {
  const area = integrateTrapezoid(points);
  if (area <= 0) return points.map(([w]) => [w, 0]);
  return points.map(([w, v]) => [w, v / area]);
}

/**
 * Evaluate nominal top-hat bandpass transmission in [center - bw/2, center + bw/2].
 */
export function topHatTransmission(
  wavelengthNm: number,
  centerNm: number,
  bandwidthNm: number,
): number {
  const half = Math.max(0.5, bandwidthNm) / 2;
  return wavelengthNm >= centerNm - half && wavelengthNm <= centerNm + half ? 1 : 0;
}

/**
 * Determine the effective excitation wavelength band [minNm, maxNm] for a channel.
 */
export function getChannelExcitationSupport(
  channel: OpticalChannelConfig,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
): { minNm: number; maxNm: number; isAssumedNarrowLine: boolean; effectiveBandwidthNm: number } {
  if (channel.excitationFilterCurve && channel.excitationFilterCurve.length >= 2) {
    return {
      minNm: channel.excitationFilterCurve[0][0],
      maxNm: channel.excitationFilterCurve[channel.excitationFilterCurve.length - 1][0],
      isAssumedNarrowLine: false,
      effectiveBandwidthNm:
        channel.excitationFilterCurve[channel.excitationFilterCurve.length - 1][0] -
        channel.excitationFilterCurve[0][0],
    };
  }
  const isAssumedNarrowLine = channel.excitationBandwidthNm === null;
  const bw =
    channel.excitationBandwidthNm !== null
      ? channel.excitationBandwidthNm
      : channel.assumedNarrowLineBandwidthNm || options.defaultNarrowLineWidthNm;
  return {
    minNm: channel.excitationCenterNm - bw / 2,
    maxNm: channel.excitationCenterNm + bw / 2,
    isAssumedNarrowLine,
    effectiveBandwidthNm: bw,
  };
}

/**
 * Determine the effective emission detection wavelength band [minNm, maxNm] for a channel.
 */
export function getChannelEmissionSupport(
  channel: OpticalChannelConfig,
): { minNm: number; maxNm: number } {
  if (channel.emissionFilterCurve && channel.emissionFilterCurve.length >= 2) {
    return {
      minNm: channel.emissionFilterCurve[0][0],
      maxNm: channel.emissionFilterCurve[channel.emissionFilterCurve.length - 1][0],
    };
  }
  const half = Math.max(1, channel.emissionBandwidthNm) / 2;
  return {
    minNm: channel.emissionCenterNm - half,
    maxNm: channel.emissionCenterNm + half,
  };
}

/**
 * Evaluate excitation-path optical transmission T_ex(lambda) * T_dichroic_ex(lambda).
 */
export function evalExcitationPathTransmission(
  channel: OpticalChannelConfig,
  wavelengthNm: number,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
): number {
  let tFilter: number;
  if (channel.excitationFilterCurve && channel.excitationFilterCurve.length >= 2) {
    tFilter = interpolateSpectrumStrict(channel.excitationFilterCurve, wavelengthNm);
  } else {
    const bw =
      channel.excitationBandwidthNm !== null
        ? channel.excitationBandwidthNm
        : channel.assumedNarrowLineBandwidthNm || options.defaultNarrowLineWidthNm;
    tFilter = topHatTransmission(wavelengthNm, channel.excitationCenterNm, bw);
  }
  if (tFilter <= 0) return 0;
  if (channel.dichroicExcitationCurve && channel.dichroicExcitationCurve.length >= 2) {
    const tDich = interpolateSpectrumStrict(channel.dichroicExcitationCurve, wavelengthNm);
    return tFilter * tDich;
  }
  return tFilter;
}

/**
 * Evaluate emission-path optical transmission T_em(lambda) * T_dichroic_em(lambda).
 */
export function evalEmissionPathTransmission(
  channel: OpticalChannelConfig,
  wavelengthNm: number,
): number {
  let tFilter: number;
  if (channel.emissionFilterCurve && channel.emissionFilterCurve.length >= 2) {
    tFilter = interpolateSpectrumStrict(channel.emissionFilterCurve, wavelengthNm);
  } else {
    tFilter = topHatTransmission(wavelengthNm, channel.emissionCenterNm, channel.emissionBandwidthNm);
  }
  if (tFilter <= 0) return 0;
  if (channel.dichroicEmissionCurve && channel.dichroicEmissionCurve.length >= 2) {
    const tDich = interpolateSpectrumStrict(channel.dichroicEmissionCurve, wavelengthNm);
    return tFilter * tDich;
  }
  return tFilter;
}

/**
 * Evaluate detector quantum efficiency QE(lambda); returns 1.0 when unmeasured.
 */
export function evalDetectorQe(channel: OpticalChannelConfig, wavelengthNm: number): number {
  if (channel.detectorQeCurve && channel.detectorQeCurve.length >= 2) {
    return interpolateSpectrumStrict(channel.detectorQeCurve, wavelengthNm);
  }
  return 1.0;
}

/**
 * Build a deterministic, wavelength-aligned grid spanning [minNm, maxNm] at stepNm,
 * merging exact boundary endpoints and any measured spectrum/filter knots inside [minNm, maxNm]
 * so piecewise-linear integration is exact even across sharp edges and non-uniform intervals.
 */
function buildAlignedGrid(
  minNm: number,
  maxNm: number,
  stepNm: number,
  extraCurves: Array<WavelengthPoint[] | null | undefined> = [],
): number[] {
  const step = Math.max(0.1, stepNm);
  if (maxNm <= minNm) return [minNm];
  const raw: number[] = [];
  for (let w = minNm; w < maxNm; w += step) {
    raw.push(Math.round(w * 10000) / 10000);
  }
  raw.push(Math.round(maxNm * 10000) / 10000);

  for (const curve of extraCurves) {
    if (!curve) continue;
    for (const [wl] of curve) {
      if (wl >= minNm && wl <= maxNm) {
        raw.push(Math.round(wl * 10000) / 10000);
      }
    }
  }
  raw.sort((a, b) => a - b);
  const unique: number[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    if (raw[i] - unique[unique.length - 1] > 1e-6) {
      unique.push(raw[i]);
    }
  }
  return unique;
}

/**
 * Calculate excitation efficiency X(i, j) in [0, 1] for a single excitation channel j:
 * X(i, j) = [ integral(Ex_norm_i(lambda) * I_ex_j(lambda) * T_ex_path_j(lambda) dlambda) ]
 *           / [ integral(I_ex_j(lambda) * T_ex_path_j(lambda) dlambda) ]
 */
export function calculateSingleChannelExcitationEfficiency(
  exNorm: WavelengthPoint[],
  channel: OpticalChannelConfig,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
): { efficiency: number; rangeWarning: string | null; assumptions: string[] } {
  const assumptions: string[] = [];
  if (exNorm.length < 2) {
    return { efficiency: 0, rangeWarning: 'Missing measured excitation spectrum', assumptions };
  }

  const support = getChannelExcitationSupport(channel, options);
  const exMin = exNorm[0][0];
  const exMax = exNorm[exNorm.length - 1][0];
  let rangeWarning: string | null = null;
  if (support.minNm < exMin || support.maxNm > exMax) {
    rangeWarning = `Excitation band (${support.minNm.toFixed(0)}–${support.maxNm.toFixed(0)} nm) extends outside measured excitation spectrum (${exMin.toFixed(0)}–${exMax.toFixed(0)} nm); unmeasured regions treated as 0 without extrapolation.`;
  }

  if (channel.excitationFilterCurve) {
    assumptions.push('Uses user-supplied measured excitation filter curve.');
  } else if (support.isAssumedNarrowLine) {
    assumptions.push(
      `Excitation bandwidth for ${channel.name} (${channel.excitationCenterNm} nm) not supplied; modeled using nominal ${support.effectiveBandwidthNm} nm narrow-line approximation.`,
    );
  } else {
    assumptions.push(
      `Nominal top-hat excitation bandpass ${channel.excitationCenterNm}/${channel.excitationBandwidthNm} nm (measured transmission curve not supplied).`,
    );
  }

  if (!channel.dichroicExcitationCurve) {
    assumptions.push('Dichroic excitation reflection curve not supplied (assumed flat 1.0 across band).');
  }

  // Use finer grid if narrow-line width is small and merge exact spectrum/filter knots
  const step = Math.min(options.stepNm, support.effectiveBandwidthNm / 10, 0.5);
  const grid = buildAlignedGrid(support.minNm, support.maxNm, Math.max(0.1, step), [
    exNorm,
    channel.excitationFilterCurve,
    channel.dichroicExcitationCurve,
  ]);

  const numeratorPts: WavelengthPoint[] = [];
  const denomPts: WavelengthPoint[] = [];
  for (const wl of grid) {
    const tPath = evalExcitationPathTransmission(channel, wl, options);
    const exVal = interpolateSpectrumStrict(exNorm, wl);
    numeratorPts.push([wl, exVal * tPath]);
    denomPts.push([wl, tPath]);
  }

  const denom = integrateTrapezoid(denomPts);
  if (denom <= 0) {
    return { efficiency: 0, rangeWarning, assumptions };
  }
  const efficiency = Math.min(1, Math.max(0, integrateTrapezoid(numeratorPts) / denom));
  return { efficiency, rangeWarning, assumptions };
}

/**
 * Calculate emission collection efficiency E(i, j) and detector-weighted collection:
 * E(i, j) = integral(Em_i(lambda) * T_em_path_j(lambda) * QE_j(lambda) dlambda) / integral(Em_i(lambda) dlambda)
 */
export function calculateEmissionCollectionEfficiency(
  emRaw: WavelengthPoint[],
  channel: OpticalChannelConfig,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
): {
  opticalCollectionEfficiency: number;
  detectorWeightedEfficiency: number;
  rangeWarning: string | null;
  assumptions: string[];
} {
  const assumptions: string[] = [];
  if (emRaw.length < 2) {
    return {
      opticalCollectionEfficiency: 0,
      detectorWeightedEfficiency: 0,
      rangeWarning: 'Missing measured emission spectrum',
      assumptions,
    };
  }

  const totalEmIntegral = integrateTrapezoid(emRaw);
  if (totalEmIntegral <= 0) {
    return {
      opticalCollectionEfficiency: 0,
      detectorWeightedEfficiency: 0,
      rangeWarning: 'Emission spectrum integral is zero',
      assumptions,
    };
  }

  const emMin = emRaw[0][0];
  const emMax = emRaw[emRaw.length - 1][0];
  const support = getChannelEmissionSupport(channel);

  let rangeWarning: string | null = null;
  if (support.minNm < emMin || support.maxNm > emMax) {
    // Only warn if there is overlap or the band extends into unmeasured territory
    if (support.maxNm >= emMin && support.minNm <= emMax) {
      rangeWarning = `Emission detection band (${support.minNm.toFixed(0)}–${support.maxNm.toFixed(0)} nm) partially extends outside measured emission spectrum (${emMin.toFixed(0)}–${emMax.toFixed(0)} nm); unmeasured regions treated as 0 without extrapolation.`;
    }
  }

  if (!channel.emissionFilterCurve) {
    assumptions.push(
      `Nominal top-hat emission bandpass ${channel.emissionCenterNm}/${channel.emissionBandwidthNm} nm (measured transmission curve not supplied).`,
    );
  }
  if (!channel.dichroicEmissionCurve) {
    assumptions.push('Dichroic emission transmission curve not supplied (assumed flat 1.0).');
  }
  if (!channel.detectorQeCurve) {
    assumptions.push('Detector quantum efficiency (QE) curve not supplied (assumed flat 1.0).');
  }

  // Integrate over the intersection of emission spectrum support and channel detection band
  const lo = Math.max(emMin, support.minNm);
  const hi = Math.min(emMax, support.maxNm);
  if (hi <= lo) {
    return {
      opticalCollectionEfficiency: 0,
      detectorWeightedEfficiency: 0,
      rangeWarning,
      assumptions,
    };
  }

  const grid = buildAlignedGrid(lo, hi, Math.min(options.stepNm, 0.5), [
    emRaw,
    channel.emissionFilterCurve,
    channel.dichroicEmissionCurve,
    channel.detectorQeCurve,
  ]);
  const opticalPts: WavelengthPoint[] = [];
  const detectorPts: WavelengthPoint[] = [];
  for (const wl of grid) {
    const emVal = interpolateSpectrumStrict(emRaw, wl);
    const tEm = evalEmissionPathTransmission(channel, wl);
    const qe = evalDetectorQe(channel, wl);
    opticalPts.push([wl, emVal * tEm]);
    detectorPts.push([wl, emVal * tEm * qe]);
  }

  const opticalCollectionEfficiency = Math.min(
    1,
    Math.max(0, integrateTrapezoid(opticalPts) / totalEmIntegral),
  );
  const detectorWeightedEfficiency = Math.min(
    1,
    Math.max(0, integrateTrapezoid(detectorPts) / totalEmIntegral),
  );

  return {
    opticalCollectionEfficiency,
    detectorWeightedEfficiency,
    rangeWarning,
    assumptions,
  };
}

/**
 * Full deterministic spectral calculation for fluorophore i in channel j,
 * supporting both sequential and simultaneous excitation configurations.
 */
export function calculateDyeInChannel(
  fluorophore: FluorophoreRecord,
  channel: OpticalChannelConfig,
  allProfileChannels: OpticalChannelConfig[],
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  stateId?: string | null,
): ChannelDyeCalculation {
  const state = getFluorophoreState(fluorophore, stateId);
  const isQuantitativeValid =
    fluorophore.dataCompleteness !== 'peak-only' &&
    !fluorophore.isSyntheticEstimate &&
    state !== null &&
    state.excitationSpectrum.length >= 2 &&
    state.emissionSpectrum.length >= 2;

  if (!isQuantitativeValid || !state) {
    return {
      fluorophoreId: fluorophore.id,
      fluorophoreName: fluorophore.name,
      stateId: state?.id || 'peak-only',
      channelId: channel.id,
      channelName: channel.name,
      excitationEfficiency: 0,
      emissionCollectionEfficiency: 0,
      detectorWeightedEmission: 0,
      combinedEfficiency: 0,
      relativeMolecularBrightness: fluorophore.molecularBrightness,
      predictedRelativeSignal: 0,
      excitationRangeWarning: 'Peak-only or incomplete spectral record — excluded from validated quantitative calculation.',
      emissionRangeWarning: null,
      assumptions: ['Peak-only or synthetic record excluded from quantitative integration.'],
      isQuantitativeValid: false,
    };
  }

  const exNorm = peakNormalize(state.excitationSpectrum);
  const assumptions: string[] = [];

  // Determine active excitation channels (single channel in sequential mode; group in simultaneous mode)
  const activeExChannels: OpticalChannelConfig[] =
    options.enableSimultaneousGroups && channel.simultaneousGroupId
      ? allProfileChannels.filter(
          (c) => c.enabled && c.simultaneousGroupId === channel.simultaneousGroupId,
        )
      : [channel];

  let totalPowerWeightedExcitation = 0;
  let primaryExEfficiency = 0;
  let exRangeWarning: string | null = null;

  for (const exCh of activeExChannels) {
    const exRes = calculateSingleChannelExcitationEfficiency(exNorm, exCh, options);
    totalPowerWeightedExcitation += exRes.efficiency * exCh.relativeSourcePower;
    if (exCh.id === channel.id) {
      primaryExEfficiency = exRes.efficiency;
      exRangeWarning = exRes.rangeWarning;
    } else if (exRes.rangeWarning && !exRangeWarning) {
      exRangeWarning = exRes.rangeWarning;
    }
    for (const a of exRes.assumptions) {
      if (!assumptions.includes(a)) assumptions.push(a);
    }
  }

  if (activeExChannels.length > 1) {
    assumptions.push(
      `Simultaneous excitation active for group "${channel.simultaneousGroupId}" (${activeExChannels.map((c) => c.name).join(' + ')}).`,
    );
  }
  if (!channel.sourcePowerMeasured) {
    assumptions.push(
      `Illumination power not experimentally calibrated (relativeSourcePower=${channel.relativeSourcePower}); signal is a relative estimate, NOT absolute photon counts.`,
    );
  }

  const emRes = calculateEmissionCollectionEfficiency(state.emissionSpectrum, channel, options);
  for (const a of emRes.assumptions) {
    if (!assumptions.includes(a)) assumptions.push(a);
  }

  // Relative molecular brightness: avoid double-counting EC since exNorm is peak-normalized to 1.0.
  const relBrightness =
    state.molecularBrightness !== null
      ? state.molecularBrightness
      : state.extinctionCoeff !== null && state.quantumYield !== null
        ? (state.extinctionCoeff * state.quantumYield) / 1000
        : null;

  let brightnessScale = 1.0;
  if (options.useMolecularBrightness) {
    if (relBrightness !== null && relBrightness > 0) {
      brightnessScale = relBrightness;
    } else {
      assumptions.push(
        'Extinction coefficient and/or quantum yield unavailable; molecular brightness scaling defaulted to 1.0 (relative shape-only score).',
      );
    }
  }

  const acquisitionScale = options.useAcquisitionScaling
    ? (channel.exposureTimeMs / 100) * channel.detectorGain
    : 1.0;

  const combinedEfficiency = primaryExEfficiency * emRes.detectorWeightedEfficiency;
  const predictedRelativeSignal =
    totalPowerWeightedExcitation *
    emRes.detectorWeightedEfficiency *
    brightnessScale *
    acquisitionScale;

  return {
    fluorophoreId: fluorophore.id,
    fluorophoreName: fluorophore.name,
    stateId: state.id,
    channelId: channel.id,
    channelName: channel.name,
    excitationEfficiency: primaryExEfficiency,
    emissionCollectionEfficiency: emRes.opticalCollectionEfficiency,
    detectorWeightedEmission: emRes.detectorWeightedEfficiency,
    combinedEfficiency,
    relativeMolecularBrightness: relBrightness,
    predictedRelativeSignal,
    excitationRangeWarning: exRangeWarning,
    emissionRangeWarning: emRes.rangeWarning,
    assumptions,
    isQuantitativeValid: true,
  };
}

/**
 * Compute pairwise area-normalized emission overlap integral in [0, 1] between two spectra.
 */
export function calculatePairwiseSpectralOverlap(
  specA: WavelengthPoint[],
  specB: WavelengthPoint[],
  stepNm = 1,
): number {
  if (specA.length < 2 || specB.length < 2) return 0;
  const aNorm = areaNormalize(specA);
  const bNorm = areaNormalize(specB);
  const lo = Math.max(aNorm[0][0], bNorm[0][0]);
  const hi = Math.min(aNorm[aNorm.length - 1][0], bNorm[bNorm.length - 1][0]);
  if (hi <= lo) return 0;
  const grid = buildAlignedGrid(lo, hi, stepNm);
  const minPts: WavelengthPoint[] = grid.map((wl) => [
    wl,
    Math.min(interpolateSpectrumStrict(aNorm, wl), interpolateSpectrumStrict(bNorm, wl)),
  ]);
  return Math.min(1, Math.max(0, integrateTrapezoid(minPts)));
}

/**
 * Score a fluorophore's compatibility with the active microscope profile.
 */
export function scoreFluorophoreCompatibility(
  fluorophore: FluorophoreRecord,
  profile: MicroscopeProfile,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  stateId?: string | null,
): FluorophoreCompatibilityScore {
  const state = getFluorophoreState(fluorophore, stateId);
  const enabledChannels = profile.channels.filter((c) => c.enabled);

  if (
    fluorophore.dataCompleteness === 'peak-only' ||
    fluorophore.isSyntheticEstimate ||
    !state ||
    state.excitationSpectrum.length < 2 ||
    state.emissionSpectrum.length < 2
  ) {
    return {
      fluorophoreId: fluorophore.id,
      fluorophoreName: fluorophore.name,
      stateId: state?.id || 'peak-only',
      recommendedChannelId: null,
      recommendedChannelName: null,
      alternativeChannels: [],
      excitationEfficiency: 0,
      emissionCollectionEfficiency: 0,
      combinedRelativeScore: 0,
      predictedBrightness: fluorophore.molecularBrightness,
      maxSpilloverRiskPercent: null,
      status: 'insufficient-spectral-info',
      confidence: 'insufficient',
      notes: [
        'Peak-only reference entry: full measured excitation and emission spectra are required for quantitative compatibility assessment.',
      ],
    };
  }

  const calcs = enabledChannels.map((ch) =>
    calculateDyeInChannel(fluorophore, ch, enabledChannels, options, state.id),
  );

  // Rank channels by combinedEfficiency (optical match independent of exposure bias)
  const ranked = [...calcs].sort((a, b) => b.combinedEfficiency - a.combinedEfficiency);
  const best = ranked[0];

  if (!best || best.combinedEfficiency <= 0) {
    return {
      fluorophoreId: fluorophore.id,
      fluorophoreName: fluorophore.name,
      stateId: state.id,
      recommendedChannelId: null,
      recommendedChannelName: null,
      alternativeChannels: [],
      excitationEfficiency: 0,
      emissionCollectionEfficiency: 0,
      combinedRelativeScore: 0,
      predictedBrightness: state.molecularBrightness,
      maxSpilloverRiskPercent: null,
      status: 'inefficient-excitation',
      confidence: 'high',
      notes: ['No enabled channel in the active microscope provides usable excitation/emission overlap.'],
    };
  }

  // Compute maximum spillover into any other enabled channel relative to the recommended primary channel
  let maxSpilloverPercent = 0;
  for (const c of ranked.slice(1)) {
    if (best.predictedRelativeSignal > options.detectionThreshold) {
      const sp = (100 * c.predictedRelativeSignal) / best.predictedRelativeSignal;
      if (sp > maxSpilloverPercent) maxSpilloverPercent = sp;
    }
  }

  const notes: string[] = [];
  let status: FluorophoreCompatibilityScore['status'] = 'compatible-under-assumptions';

  if (best.excitationEfficiency < 0.12) {
    status = 'inefficient-excitation';
    notes.push(
      `Low excitation efficiency (${(best.excitationEfficiency * 100).toFixed(1)}%) in best channel ${best.channelName}.`,
    );
  } else if (best.detectorWeightedEmission < 0.12) {
    status = 'inefficient-emission';
    notes.push(
      `Low emission collection (${(best.detectorWeightedEmission * 100).toFixed(1)}%) through ${best.channelName} emission filter.`,
    );
  } else if (maxSpilloverPercent > 20) {
    status = 'high-multiplex-interference';
    notes.push(
      `Strong secondary channel spillover (${maxSpilloverPercent.toFixed(1)}%) into another enabled channel; check multiplex panel conflicts.`,
    );
  } else if (best.combinedEfficiency < 0.15 || maxSpilloverPercent > 8) {
    status = 'potentially-compatible';
    notes.push('Usable under nominal optical assumptions, but review efficiency and adjacent-channel spillover.');
  } else {
    notes.push('Compatible under current nominal/configured microscope assumptions (not a substitute for experimental reagent validation).');
  }

  const confidence: FluorophoreCompatibilityScore['confidence'] =
    profile.isNominalConfiguration || best.relativeMolecularBrightness === null
      ? 'moderate'
      : 'high';

  return {
    fluorophoreId: fluorophore.id,
    fluorophoreName: fluorophore.name,
    stateId: state.id,
    recommendedChannelId: best.channelId,
    recommendedChannelName: best.channelName,
    alternativeChannels: ranked
      .slice(1)
      .filter((c) => c.combinedEfficiency >= 0.05)
      .slice(0, 3)
      .map((c) => ({
        channelId: c.channelId,
        channelName: c.channelName,
        combinedEfficiency: c.combinedEfficiency,
        predictedRelativeSignal: c.predictedRelativeSignal,
      })),
    excitationEfficiency: best.excitationEfficiency,
    emissionCollectionEfficiency: best.detectorWeightedEmission,
    combinedRelativeScore: best.combinedEfficiency,
    predictedBrightness: best.relativeMolecularBrightness,
    maxSpilloverRiskPercent: Math.round(maxSpilloverPercent * 100) / 100,
    status,
    confidence,
    notes,
  };
}

/**
 * Parse a 2-column (wavelength, value) or 3-column (wavelength, ex, em) CSV/TXT spectral file.
 */
export function parseSpectrumCsv(
  rawText: string,
): {
  mode: 'single-curve' | 'ex-em-pair';
  curve1: WavelengthPoint[];
  curve2: WavelengthPoint[];
  notes: string[];
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const notes: string[] = [];
  const col1: WavelengthPoint[] = [];
  const col2: WavelengthPoint[] = [];
  let hasThirdCol = false;

  for (const line of lines) {
    const parts = line.split(/[,\t;]+/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const wl = Number(parts[0]);
    const v1 = Number(parts[1]);
    if (!Number.isFinite(wl) || !Number.isFinite(v1)) continue; // skips header row
    if (wl < 150 || wl > 2000) continue;
    col1.push([wl, Math.max(0, v1)]);
    if (parts.length >= 3) {
      const v2 = Number(parts[2]);
      if (Number.isFinite(v2)) {
        hasThirdCol = true;
        col2.push([wl, Math.max(0, v2)]);
      }
    }
  }

  col1.sort((a, b) => a[0] - b[0]);
  col2.sort((a, b) => a[0] - b[0]);

  // If values appear to be percentages (max > 1.5 and <= 105), scale to 0..1 and log explicitly
  const normalizeIfPercent = (pts: WavelengthPoint[], label: string): WavelengthPoint[] => {
    const maxV = pts.reduce((m, [, v]) => Math.max(m, v), 0);
    if (maxV > 1.5) {
      const divisor = maxV <= 105 ? 100 : maxV;
      notes.push(`${label} values exceeded 1.0 (max=${maxV.toFixed(2)}); scaled by 1/${divisor.toFixed(2)} to [0, 1].`);
      return pts.map(([w, v]) => [w, Math.min(1, v / divisor)]);
    }
    return pts;
  };

  const c1 = normalizeIfPercent(col1, hasThirdCol ? 'Excitation' : 'Curve');
  const c2 = hasThirdCol ? normalizeIfPercent(col2, 'Emission') : [];

  return {
    mode: hasThirdCol && c2.length >= 2 ? 'ex-em-pair' : 'single-curve',
    curve1: c1,
    curve2: c2,
    notes,
  };
}
