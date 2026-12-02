import {
  calculateDyeInChannel,
  DEFAULT_ENGINE_OPTIONS,
} from '@/spectral-engine';
import {
  ABUNDANCE_PLANNING_MULTIPLIERS,
  calculateBiologicalContamination,
  calculateDirectionalSpilloverMatrix,
  DEFAULT_SPILLOVER_THRESHOLDS,
  evaluatePanelConflicts,
} from '@/spillover';
import type {
  AlternativeDyeRecommendation,
  AntibodyInventoryItem,
  FluorophoreRecord,
  MicroscopeProfile,
  OpticalChannelConfig,
  OptimizationPriority,
  OptimizedPanelCandidate,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverThresholds,
} from '@/types';

export interface RecommendationOptions {
  preferredManufacturers?: string[];
  maxBudgetUsd?: number | null;
  inventory?: AntibodyInventoryItem[];
  allowKitOnly?: boolean;
  topK?: number;
}

export interface OptimizerOptions {
  priority: OptimizationPriority;
  engineOptions?: SpectralEngineOptions;
  thresholds?: SpilloverThresholds;
  preferredManufacturers?: string[];
  maxBudgetUsd?: number | null;
  inventory?: AntibodyInventoryItem[];
  candidateDyesPerChannel?: number;
  beamWidth?: number;
  topK?: number;
}

interface PriorityWeights {
  detection: number;
  brightness: number;
  sbr: number;
  spillover: number;
  bioContam: number;
  weakMarker: number;
  assayCompat: number;
  cost: number;
}

const PRIORITY_WEIGHTS: Record<OptimizationPriority, PriorityWeights> = {
  'max-spectral-separation': {
    detection: 25,
    brightness: 10,
    sbr: 20,
    spillover: 50,
    bioContam: 35,
    weakMarker: 20,
    assayCompat: 15,
    cost: 0,
  },
  'max-brightness': {
    detection: 35,
    brightness: 45,
    sbr: 20,
    spillover: 25,
    bioContam: 20,
    weakMarker: 20,
    assayCompat: 10,
    cost: 0,
  },
  'low-abundance-detection': {
    detection: 35,
    brightness: 35,
    sbr: 35,
    spillover: 30,
    bioContam: 40,
    weakMarker: 50,
    assayCompat: 15,
    cost: 0,
  },
  'quantitative-colocalization': {
    detection: 25,
    brightness: 15,
    sbr: 30,
    spillover: 60,
    bioContam: 55,
    weakMarker: 25,
    assayCompat: 15,
    cost: 0,
  },
  'live-cell-compatibility': {
    detection: 25,
    brightness: 15,
    sbr: 20,
    spillover: 30,
    bioContam: 25,
    weakMarker: 20,
    assayCompat: 60,
    cost: 0,
  },
  'max-multiplex-capacity': {
    detection: 30,
    brightness: 15,
    sbr: 20,
    spillover: 35,
    bioContam: 25,
    weakMarker: 20,
    assayCompat: 15,
    cost: 0,
  },
  'lowest-cost': {
    detection: 25,
    brightness: 10,
    sbr: 15,
    spillover: 30,
    bioContam: 20,
    weakMarker: 15,
    assayCompat: 15,
    cost: 40,
  },
};

function isAssayCompatible(marker: PanelMarker, fl: FluorophoreRecord): boolean {
  const isFixed = marker.assayMode === 'fixed-cell' || marker.assayMode === 'organoid-fixed';
  const isLive = marker.assayMode === 'live-cell' || marker.assayMode === 'organoid-live';
  if (isFixed && fl.fixationCompatible === 'no') return false;
  if (isLive && fl.liveCellCompatible === 'no') return false;
  // For antibodies, prefer organic dyes (not nuclear/membrane functional probes)
  if (
    (marker.stainingType === 'direct-conjugate' || marker.stainingType === 'indirect-secondary') &&
    fl.category !== 'organic-dye' &&
    fl.category !== 'user-custom'
  ) {
    return false;
  }
  if (marker.stainingType === 'fluorescent-protein' && fl.category !== 'fluorescent-protein') {
    return false;
  }
  return true;
}

function findInventoryPrice(
  target: string,
  fluorophoreName: string,
  inventory: AntibodyInventoryItem[] = [],
): number | null {
  const t = target.trim().toLowerCase();
  const f = fluorophoreName.trim().toLowerCase();
  const match = inventory.find(
    (item) =>
      item.target.trim().toLowerCase() === t &&
      item.fluorophore.trim().toLowerCase() === f &&
      item.unitPriceUsd !== null,
  );
  return match?.unitPriceUsd ?? null;
}

/**
 * Recommend ranked alternative fluorophores (and enabled channels) for a target marker
 * in the context of the active microscope and remaining panel markers.
 */
export function recommendAlternativeFluorophores(
  markerId: string,
  markers: PanelMarker[],
  allFluorophores: FluorophoreRecord[],
  profile: MicroscopeProfile,
  engineOptions: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  recOptions: RecommendationOptions = {},
): AlternativeDyeRecommendation[] {
  const targetMarker = markers.find((m) => m.id === markerId);
  if (!targetMarker) return [];

  const flMap = new Map(allFluorophores.map((f) => [f.id, f]));
  const enabledChannels = profile.channels.filter((c) => c.enabled);
  const otherSameRound = markers.filter(
    (m) => m.id !== markerId && m.imagingRound === targetMarker.imagingRound,
  );
  const occupiedChannelIds = new Set(
    otherSameRound.map((m) => m.assignedChannelId).filter(Boolean) as string[],
  );

  // Exclude channels mutually exclusive with occupied channels
  const blockedChannelIds = new Set<string>();
  const chMap = new Map(profile.channels.map((c) => [c.id, c]));
  for (const occId of occupiedChannelIds) {
    const ch = chMap.get(occId);
    if (!ch) continue;
    for (const exId of ch.mutuallyExclusiveWith) blockedChannelIds.add(exId);
  }

  const candidateChannels: OpticalChannelConfig[] = targetMarker.lockedChannel && targetMarker.assignedChannelId
    ? enabledChannels.filter((c) => c.id === targetMarker.assignedChannelId)
    : enabledChannels.filter((c) => !occupiedChannelIds.has(c.id) && !blockedChannelIds.has(c.id));

  // If all channels are occupied, still evaluate targetMarker's own current channel (if enabled)
  if (candidateChannels.length === 0 && targetMarker.assignedChannelId) {
    const cur = enabledChannels.find((c) => c.id === targetMarker.assignedChannelId);
    if (cur) candidateChannels.push(cur);
  }
  if (candidateChannels.length === 0) return [];

  const currentFl = targetMarker.fluorophoreId ? flMap.get(targetMarker.fluorophoreId) : null;
  const currentName = currentFl?.name || 'Unassigned';
  const prefMfgs = (recOptions.preferredManufacturers || []).map((s) => s.toLowerCase());
  const topK = recOptions.topK ?? 8;

  // Precompute quantitative candidates
  const validDyes = allFluorophores.filter(
    (f) =>
      f.dataCompleteness !== 'peak-only' &&
      !f.isSyntheticEstimate &&
      f.states.length > 0 &&
      isAssayCompatible(targetMarker, f) &&
      (recOptions.allowKitOnly !== false || f.conjugationAvailable !== 'kit-only'),
  );

  const recommendations: AlternativeDyeRecommendation[] = [];
  const abundanceMult = ABUNDANCE_PLANNING_MULTIPLIERS[targetMarker.abundance];

  for (const ch of candidateChannels) {
    for (const fl of validDyes) {
      if (fl.id === targetMarker.fluorophoreId && ch.id === targetMarker.assignedChannelId) {
        continue;
      }
      const calc = calculateDyeInChannel(fl, ch, enabledChannels, engineOptions);
      if (!calc.isQuantitativeValid || calc.combinedEfficiency < 0.08) continue;

      // Evaluate directional spillover both FROM candidate INTO other markers' channels
      // AND FROM other markers INTO candidate's channel
      let maxSpillover = 0;
      for (const other of otherSameRound) {
        if (!other.fluorophoreId || !other.assignedChannelId) continue;
        const otherFl = flMap.get(other.fluorophoreId);
        const otherCh = chMap.get(other.assignedChannelId);
        if (!otherFl || !otherCh || otherFl.dataCompleteness === 'peak-only') continue;

        // Candidate -> other channel
        const candInOther = calculateDyeInChannel(fl, otherCh, enabledChannels, engineOptions);
        if (calc.predictedRelativeSignal > engineOptions.detectionThreshold) {
          const spOut = (100 * candInOther.predictedRelativeSignal) / calc.predictedRelativeSignal;
          if (spOut > maxSpillover) maxSpillover = spOut;
        }
        // Other -> candidate channel
        const otherInPrimary = calculateDyeInChannel(
          otherFl,
          otherCh,
          enabledChannels,
          engineOptions,
          other.fluorophoreStateId,
        );
        const otherInCand = calculateDyeInChannel(
          otherFl,
          ch,
          enabledChannels,
          engineOptions,
          other.fluorophoreStateId,
        );
        if (otherInPrimary.predictedRelativeSignal > engineOptions.detectionThreshold) {
          const spIn =
            (100 * otherInCand.predictedRelativeSignal) / otherInPrimary.predictedRelativeSignal;
          if (spIn > maxSpillover) maxSpillover = spIn;
        }
      }

      const brightnessNorm =
        calc.relativeMolecularBrightness !== null
          ? Math.min(1, calc.relativeMolecularBrightness / 100)
          : 0.4;
      const isWeakTarget = targetMarker.abundance === 'very-low' || targetMarker.abundance === 'low';
      const brightnessBonus = isWeakTarget ? brightnessNorm * 30 : brightnessNorm * 15;
      const mfgBonus =
        prefMfgs.length > 0 && prefMfgs.some((m) => fl.manufacturer.toLowerCase().includes(m))
          ? 6
          : 0;
      const conjNote =
        fl.conjugationAvailable === 'kit-only'
          ? 'Available primarily as conjugation kit (verify pre-conjugated catalog availability).'
          : fl.conjugationAvailable === 'genetically-encoded'
            ? 'Genetically encoded fluorescent protein.'
            : 'Commonly available as pre-conjugated antibodies or labeling kits (verify specific clone availability).';

      const invPrice = findInventoryPrice(targetMarker.targetProtein, fl.name, recOptions.inventory);
      const budgetPenalty =
        recOptions.maxBudgetUsd != null && invPrice !== null && invPrice > recOptions.maxBudgetUsd
          ? 25
          : 0;

      const score =
        calc.excitationEfficiency * 35 +
        calc.detectorWeightedEmission * 35 +
        brightnessBonus +
        mfgBonus -
        Math.min(60, maxSpillover * (abundanceMult >= 2.5 ? 2.2 : 1.5)) -
        budgetPenalty;

      const movedChannel = ch.id !== targetMarker.assignedChannelId;
      const rationale = [
        `${fl.name} in ${ch.name} (${ch.emissionCenterNm}/${ch.emissionBandwidthNm} nm): Ex ${(calc.excitationEfficiency * 100).toFixed(1)}%, Em ${(calc.detectorWeightedEmission * 100).toFixed(1)}%`,
        calc.relativeMolecularBrightness !== null
          ? `molecular brightness ${calc.relativeMolecularBrightness.toFixed(1)}`
          : 'brightness unverified',
        `max panel spillover ${maxSpillover.toFixed(1)}%`,
        movedChannel ? `moves marker to unused ${ch.name} channel` : 'keeps current channel',
        conjNote,
      ].join('; ');

      recommendations.push({
        markerId: targetMarker.id,
        targetProtein: targetMarker.targetProtein,
        currentFluorophoreId: targetMarker.fluorophoreId,
        currentFluorophoreName: currentName,
        recommendedFluorophoreId: fl.id,
        recommendedFluorophoreName: fl.name,
        recommendedChannelId: ch.id,
        recommendedChannelName: ch.name,
        conjugationStatus: fl.conjugationAvailable,
        excitationEfficiency: calc.excitationEfficiency,
        emissionCollectionEfficiency: calc.detectorWeightedEmission,
        predictedBrightness: calc.relativeMolecularBrightness,
        maxPanelSpilloverPercent: Math.round(maxSpillover * 100) / 100,
        score: Math.round(score * 100) / 100,
        rationale,
      });
    }
  }

  return recommendations.sort((a, b) => b.score - a.score).slice(0, topK);
}

/**
 * Score a complete candidate multiplex panel with full component breakdown.
 */
export function scorePanelCandidate(
  markers: PanelMarker[],
  flMap: Map<string, FluorophoreRecord>,
  profile: MicroscopeProfile,
  priority: OptimizationPriority,
  engineOptions: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  thresholds: SpilloverThresholds = DEFAULT_SPILLOVER_THRESHOLDS,
  inventory: AntibodyInventoryItem[] = [],
): OptimizedPanelCandidate {
  const weights = PRIORITY_WEIGHTS[priority];
  const activeChannels = profile.channels.filter((c) => c.enabled);
  const chMap = new Map(profile.channels.map((c) => [c.id, c]));

  let sumCombinedEff = 0;
  let sumBrightness = 0;
  let weakMarkerRisk = 0;
  let assayCompatScore = 0;
  let pricedCount = 0;
  let totalCostUsd = 0;
  let evaluatedCount = 0;

  for (const m of markers) {
    const fl = m.fluorophoreId ? flMap.get(m.fluorophoreId) : undefined;
    const ch = m.assignedChannelId ? chMap.get(m.assignedChannelId) : undefined;
    if (!fl || !ch || !ch.enabled) continue;

    const calc = calculateDyeInChannel(fl, ch, activeChannels, engineOptions, m.fluorophoreStateId);
    evaluatedCount += 1;
    sumCombinedEff += calc.combinedEfficiency;

    const brightNorm =
      calc.relativeMolecularBrightness !== null
        ? Math.min(1, calc.relativeMolecularBrightness / 100)
        : 0.4;
    sumBrightness += brightNorm;

    if (m.abundance === 'very-low' || m.abundance === 'low') {
      const weakness = Math.max(0, 0.35 - calc.combinedEfficiency) * 2 + Math.max(0, 0.5 - brightNorm);
      weakMarkerRisk += weakness;
    }

    const isLive = m.assayMode === 'live-cell' || m.assayMode === 'organoid-live';
    const isFixed = m.assayMode === 'fixed-cell' || m.assayMode === 'organoid-fixed';
    if (isLive) {
      assayCompatScore += fl.liveCellCompatible === 'yes' ? 1 : fl.liveCellCompatible === 'limited' ? 0.5 : 0;
    } else if (isFixed) {
      assayCompatScore += fl.fixationCompatible === 'yes' ? 1 : fl.fixationCompatible === 'limited' ? 0.6 : 0;
    } else {
      assayCompatScore += 0.8;
    }

    const price = findInventoryPrice(m.targetProtein, fl.name, inventory);
    if (price !== null) {
      pricedCount += 1;
      totalCostUsd += price;
    }
  }

  const meanCombinedEfficiency = evaluatedCount > 0 ? sumCombinedEff / evaluatedCount : 0;
  const meanBrightness = evaluatedCount > 0 ? sumBrightness / evaluatedCount : 0;
  const meanAssayCompat = evaluatedCount > 0 ? assayCompatScore / evaluatedCount : 0;

  // Directional spillover across same-round markers
  const evalRes = evaluatePanelConflicts(markers, flMap, profile, engineOptions, thresholds);
  let maxSpilloverPercent = 0;
  let sumSpilloverPenalty = 0;
  for (const [, spMatrix] of evalRes.spilloverByRound.entries()) {
    const usedIds = new Set(spMatrix.rows.map((r) => r.primaryChannelId));
    for (const row of spMatrix.rows) {
      for (const cell of row.cells) {
        if (cell.isPrimary) continue;
        if (cell.spilloverPercent === null) {
          sumSpilloverPenalty += 50;
          continue;
        }
        if (usedIds.has(cell.receiverChannelId)) {
          if (cell.spilloverPercent > maxSpilloverPercent) {
            maxSpilloverPercent = cell.spilloverPercent;
          }
          sumSpilloverPenalty += cell.spilloverPercent;
        }
      }
    }
  }

  const contamination = calculateBiologicalContamination(markers, flMap, profile, engineOptions);
  let meanSbrNorm = 0;
  let bioContamPenalty = 0;
  if (contamination.length > 0) {
    for (const c of contamination) {
      const sbr = Math.min(50, c.expectedSignalToBackground ?? 0) / 50;
      meanSbrNorm += sbr;
      bioContamPenalty += Math.min(100, c.totalContaminationPercent ?? 100) / 100;
    }
    meanSbrNorm /= contamination.length;
    bioContamPenalty /= contamination.length;
  }

  const errorIssues = evalRes.issues.filter((i) => i.severity === 'error');
  const conflictPenalty = errorIssues.length * 35;

  const detectionEfficiency = Math.round(meanCombinedEfficiency * weights.detection * 100) / 100;
  const predictedBrightness = Math.round(meanBrightness * weights.brightness * 100) / 100;
  const signalToBackground = Math.round(meanSbrNorm * weights.sbr * 100) / 100;
  const spilloverPenalty =
    Math.round(Math.min(1, sumSpilloverPenalty / Math.max(1, evaluatedCount * 25)) * weights.spillover * 100) / 100;
  const biologicalContaminationPenalty =
    Math.round(Math.min(1, bioContamPenalty) * weights.bioContam * 100) / 100;
  const weakMarkerRiskPenalty =
    Math.round(Math.min(1, weakMarkerRisk / Math.max(1, evaluatedCount)) * weights.weakMarker * 100) / 100;
  const assayCompatWeighted = Math.round(meanAssayCompat * weights.assayCompat * 100) / 100;
  const costPenalty =
    weights.cost > 0 && pricedCount > 0
      ? Math.min(weights.cost, (totalCostUsd / (pricedCount * 800)) * weights.cost)
      : 0;

  const totalScore =
    Math.round(
      (detectionEfficiency +
        predictedBrightness +
        signalToBackground +
        assayCompatWeighted -
        spilloverPenalty -
        biologicalContaminationPenalty -
        conflictPenalty -
        weakMarkerRiskPenalty -
        costPenalty) *
        100,
    ) / 100;

  return {
    rank: 1,
    markers,
    totalScore,
    scoreBreakdown: {
      detectionEfficiency,
      predictedBrightness,
      signalToBackground,
      spilloverPenalty,
      biologicalContaminationPenalty,
      channelConflictPenalty: conflictPenalty,
      weakMarkerRiskPenalty,
      assayCompatibilityScore: assayCompatWeighted,
    },
    maxSpilloverPercent: Math.round(maxSpilloverPercent * 100) / 100,
    meanCombinedEfficiency: Math.round(meanCombinedEfficiency * 1000) / 1000,
    conflictCount: errorIssues.length,
    searchMethod: 'Constraint-based beam search over pre-filtered verified fluorophore-channel candidates',
    isProvenGlobalOptimum: false,
    summary: `Mean optical efficiency ${(meanCombinedEfficiency * 100).toFixed(1)}%, max active spillover ${maxSpilloverPercent.toFixed(1)}%, ${errorIssues.length} critical conflict(s).`,
  };
}

/**
 * Constraint-based panel optimizer using beam search over locked and unlocked markers.
 * Strictly respects:
 *  - lockedFluorophore & lockedChannel
 *  - disabled microscope channels
 *  - mutually exclusive channels within the same imaging round
 *  - assay compatibility (fixed vs live, antibody vs FP)
 * Returns up to top 5 diverse ranked alternative panels with full score breakdowns.
 */
export function optimizeMultiplexPanel(
  markers: PanelMarker[],
  allFluorophores: FluorophoreRecord[],
  profile: MicroscopeProfile,
  opt: OptimizerOptions,
): OptimizedPanelCandidate[] {
  const engineOptions = opt.engineOptions || DEFAULT_ENGINE_OPTIONS;
  const thresholds = opt.thresholds || DEFAULT_SPILLOVER_THRESHOLDS;
  const topK = opt.topK ?? 5;
  const beamWidth = opt.beamWidth ?? 36;
  const dyesPerChannel = opt.candidateDyesPerChannel ?? 4;

  const flMap = new Map(allFluorophores.map((f) => [f.id, f]));
  const enabledChannels = profile.channels.filter((c) => c.enabled);
  const chMap = new Map(profile.channels.map((c) => [c.id, c]));

  if (markers.length === 0 || enabledChannels.length === 0) return [];

  const validVerified = allFluorophores.filter(
    (f) => f.dataCompleteness !== 'peak-only' && !f.isSyntheticEstimate && f.states.length > 0,
  );

  // Precompute top candidate fluorophores per enabled channel for fast combinatorial search
  const topDyesByChannel = new Map<string, Array<{ fl: FluorophoreRecord; eff: number; bright: number }>>();
  for (const ch of enabledChannels) {
    const scored = validVerified
      .map((fl) => {
        const calc = calculateDyeInChannel(fl, ch, enabledChannels, engineOptions);
        return {
          fl,
          eff: calc.combinedEfficiency,
          bright: calc.relativeMolecularBrightness ?? 30,
        };
      })
      .filter((x) => x.eff >= 0.08)
      .sort((a, b) => {
        const scoreA =
          opt.priority === 'max-brightness' || opt.priority === 'low-abundance-detection'
            ? a.eff * 0.6 + Math.min(1, a.bright / 100) * 0.4
            : a.eff;
        const scoreB =
          opt.priority === 'max-brightness' || opt.priority === 'low-abundance-detection'
            ? b.eff * 0.6 + Math.min(1, b.bright / 100) * 0.4
            : b.eff;
        return scoreB - scoreA;
      });
    topDyesByChannel.set(ch.id, scored.slice(0, Math.max(dyesPerChannel * 3, 12)));
  }

  // Order markers: locked first, then essential/low-abundance markers first so they claim optimal channels
  const importanceRank: Record<PanelMarker['importance'], number> = {
    essential: 0,
    high: 1,
    standard: 2,
    optional: 3,
  };
  const indexedMarkers = markers.map((m, idx) => ({ m, idx }));
  indexedMarkers.sort((a, b) => {
    const lockA = (a.m.lockedFluorophore ? 2 : 0) + (a.m.lockedChannel ? 2 : 0);
    const lockB = (b.m.lockedFluorophore ? 2 : 0) + (b.m.lockedChannel ? 2 : 0);
    if (lockA !== lockB) return lockB - lockA;
    if (importanceRank[a.m.importance] !== importanceRank[b.m.importance]) {
      return importanceRank[a.m.importance] - importanceRank[b.m.importance];
    }
    return ABUNDANCE_PLANNING_MULTIPLIERS[a.m.abundance] - ABUNDANCE_PLANNING_MULTIPLIERS[b.m.abundance];
  });

  type PartialState = {
    assigned: Map<number, PanelMarker>;
    usedByRound: Map<number, Set<string>>;
    heuristicScore: number;
  };

  let beam: PartialState[] = [
    {
      assigned: new Map<number, PanelMarker>(),
      usedByRound: new Map<number, Set<string>>(),
      heuristicScore: 0,
    },
  ];

  let totalExpandedLeaves = 1;
  let prunedByBeam = false;

  for (const { m, idx } of indexedMarkers) {
    const round = m.imagingRound || 1;
    const nextBeam: PartialState[] = [];

    for (const state of beam) {
      const usedSet = state.usedByRound.get(round) || new Set<string>();

      // Determine mutually exclusive channels blocked by already-used channels in this round
      const blocked = new Set<string>();
      for (const uId of usedSet) {
        const uch = chMap.get(uId);
        if (!uch) continue;
        for (const exId of uch.mutuallyExclusiveWith) blocked.add(exId);
      }

      // Determine candidate channels for marker m
      let allowedChannels: OpticalChannelConfig[];
      if (m.lockedChannel && m.assignedChannelId) {
        const lockedCh = chMap.get(m.assignedChannelId);
        allowedChannels = lockedCh ? [lockedCh] : [];
      } else {
        allowedChannels = enabledChannels.filter((c) => !usedSet.has(c.id) && !blocked.has(c.id));
      }

      if (allowedChannels.length === 0) {
        // Fallback: keep current channel if no free channel exists (will incur conflict penalty transparently)
        const fallbackCh = m.assignedChannelId ? chMap.get(m.assignedChannelId) : enabledChannels[0];
        if (fallbackCh) allowedChannels = [fallbackCh];
      }

      const candidateAssignments: Array<{ flId: string | null; chId: string; quickGain: number }> = [];

      if (m.lockedFluorophore && m.fluorophoreId) {
        const lockedFl = flMap.get(m.fluorophoreId);
        for (const ch of allowedChannels) {
          const eff = lockedFl
            ? calculateDyeInChannel(lockedFl, ch, enabledChannels, engineOptions, m.fluorophoreStateId)
                .combinedEfficiency
            : 0;
          candidateAssignments.push({ flId: m.fluorophoreId, chId: ch.id, quickGain: eff * 30 });
        }
      } else {
        for (const ch of allowedChannels) {
          const pool = (topDyesByChannel.get(ch.id) || [])
            .filter((item) => isAssayCompatible(m, item.fl))
            .slice(0, dyesPerChannel);

          // Ensure current fluorophore is also considered if compatible
          if (m.fluorophoreId && !pool.some((p) => p.fl.id === m.fluorophoreId)) {
            const curFl = flMap.get(m.fluorophoreId);
            if (curFl && curFl.dataCompleteness !== 'peak-only' && isAssayCompatible(m, curFl)) {
              const calc = calculateDyeInChannel(curFl, ch, enabledChannels, engineOptions);
              if (calc.combinedEfficiency >= 0.05) {
                pool.push({
                  fl: curFl,
                  eff: calc.combinedEfficiency,
                  bright: calc.relativeMolecularBrightness ?? 30,
                });
              }
            }
          }

          for (const item of pool) {
            // Avoid repeating exact same fluorophore across two markers in the same round
            let dupFl = false;
            for (const prev of state.assigned.values()) {
              if (prev.imagingRound === round && prev.fluorophoreId === item.fl.id) {
                dupFl = true;
                break;
              }
            }
            if (dupFl) continue;

            // Quick pairwise spillover penalty against already assigned markers in this round
            let pairPenalty = 0;
            const candPrimary = calculateDyeInChannel(item.fl, ch, enabledChannels, engineOptions);
            for (const prev of state.assigned.values()) {
              if (prev.imagingRound !== round || !prev.fluorophoreId || !prev.assignedChannelId) continue;
              const prevFl = flMap.get(prev.fluorophoreId);
              const prevCh = chMap.get(prev.assignedChannelId);
              if (!prevFl || !prevCh || prevFl.dataCompleteness === 'peak-only') continue;
              const candInPrev = calculateDyeInChannel(item.fl, prevCh, enabledChannels, engineOptions);
              if (candPrimary.predictedRelativeSignal > engineOptions.detectionThreshold) {
                pairPenalty += (100 * candInPrev.predictedRelativeSignal) / candPrimary.predictedRelativeSignal;
              }
              const prevInPrimary = calculateDyeInChannel(prevFl, prevCh, enabledChannels, engineOptions);
              const prevInCand = calculateDyeInChannel(prevFl, ch, enabledChannels, engineOptions);
              if (prevInPrimary.predictedRelativeSignal > engineOptions.detectionThreshold) {
                pairPenalty += (100 * prevInCand.predictedRelativeSignal) / prevInPrimary.predictedRelativeSignal;
              }
            }

            const brightScore = Math.min(1, item.bright / 100) * 15;
            const quickGain = item.eff * 40 + brightScore - pairPenalty * 0.9;
            candidateAssignments.push({ flId: item.fl.id, chId: ch.id, quickGain });
          }
        }
      }

      // If no verified compatible dye could be assigned, retain original marker state
      if (candidateAssignments.length === 0) {
        candidateAssignments.push({
          flId: m.fluorophoreId,
          chId: m.assignedChannelId || enabledChannels[0].id,
          quickGain: -10,
        });
      }

      totalExpandedLeaves = Math.min(1_000_000, totalExpandedLeaves * candidateAssignments.length);

      for (const choice of candidateAssignments) {
        const nextAssigned = new Map(state.assigned);
        nextAssigned.set(idx, {
          ...m,
          fluorophoreId: choice.flId,
          fluorophoreStateId:
            choice.flId === m.fluorophoreId
              ? m.fluorophoreStateId
              : flMap.get(choice.flId || '')?.defaultStateId || null,
          assignedChannelId: choice.chId,
        });
        const nextUsedByRound = new Map<number, Set<string>>();
        for (const [rKey, rSet] of state.usedByRound.entries()) {
          nextUsedByRound.set(rKey, new Set(rSet));
        }
        if (!nextUsedByRound.has(round)) nextUsedByRound.set(round, new Set());
        nextUsedByRound.get(round)!.add(choice.chId);

        nextBeam.push({
          assigned: nextAssigned,
          usedByRound: nextUsedByRound,
          heuristicScore: state.heuristicScore + choice.quickGain,
        });
      }
    }

    nextBeam.sort((a, b) => b.heuristicScore - a.heuristicScore);
    if (nextBeam.length > beamWidth) {
      prunedByBeam = true;
      beam = nextBeam.slice(0, beamWidth);
    } else {
      beam = nextBeam;
    }
  }

  // Fully score all surviving complete panels using the exact multi-objective scoring function
  const scoredCandidates: OptimizedPanelCandidate[] = [];
  const seenSignatures = new Set<string>();

  for (const state of beam) {
    const orderedMarkers: PanelMarker[] = markers.map((_, i) => state.assigned.get(i) || markers[i]);
    const sig = orderedMarkers.map((m) => `${m.id}:${m.fluorophoreId}:${m.assignedChannelId}`).join('|');
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    const candidate = scorePanelCandidate(
      orderedMarkers,
      flMap,
      profile,
      opt.priority,
      engineOptions,
      thresholds,
      opt.inventory,
    );
    candidate.searchMethod = prunedByBeam
      ? `Constraint-based beam search (width=${beamWidth}, top ${dyesPerChannel} verified dyes/channel)`
      : `Exhaustive enumeration over pre-filtered candidate space (${dyesPerChannel} dyes/channel)`;
    // Never claim global optimality over the entire fluorophore database because candidates were pre-filtered per channel
    candidate.isProvenGlobalOptimum = false;
    scoredCandidates.push(candidate);
  }

  scoredCandidates.sort((a, b) => b.totalScore - a.totalScore);
  return scoredCandidates.slice(0, topK).map((c, idx) => ({ ...c, rank: idx + 1 }));
}

/**
 * Convenience helper to compute the directional spillover matrix directly for a list of PanelMarkers.
 */
export function computePanelSpilloverMatrix(
  markers: PanelMarker[],
  flMap: Map<string, FluorophoreRecord>,
  profile: MicroscopeProfile,
  engineOptions: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  thresholds: SpilloverThresholds = DEFAULT_SPILLOVER_THRESHOLDS,
) {
  const inputs = markers
    .filter((m) => m.fluorophoreId && m.assignedChannelId)
    .map((m) => {
      const fl = flMap.get(m.fluorophoreId!);
      if (!fl) return null;
      return {
        fluorophore: fl,
        stateId: m.fluorophoreStateId,
        primaryChannelId: m.assignedChannelId!,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return calculateDirectionalSpilloverMatrix(inputs, profile, engineOptions, thresholds);
}
