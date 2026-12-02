import {
  calculateDyeInChannel,
  DEFAULT_ENGINE_OPTIONS,
  getFluorophoreState,
} from '@/spectral-engine';
import type {
  BiologicalContaminationCell,
  BiologicalContaminationSummary,
  ChannelDyeCalculation,
  FluorophoreRecord,
  MicroscopeProfile,
  OpticalChannelConfig,
  PanelIssue,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverCell,
  SpilloverMatrixResult,
  SpilloverSeverity,
  SpilloverThresholds,
  TargetAbundance,
} from '@/types';

export const DEFAULT_SPILLOVER_THRESHOLDS: SpilloverThresholds = {
  lowMax: 1,
  reviewMax: 5,
  moderateMax: 10,
  highMax: 20,
};

/**
 * Relative abundance planning multipliers used ONLY when experimental primary intensity
 * is not provided by the user. Explicitly documented as relative planning assumptions.
 */
export const ABUNDANCE_PLANNING_MULTIPLIERS: Record<TargetAbundance, number> = {
  'very-low': 0.2,
  low: 0.5,
  medium: 1.0,
  high: 2.5,
  'very-high': 5.0,
};

export function classifySpilloverSeverity(
  spilloverPercent: number | null,
  isPrimary: boolean,
  thresholds: SpilloverThresholds = DEFAULT_SPILLOVER_THRESHOLDS,
): SpilloverSeverity {
  if (spilloverPercent === null || !Number.isFinite(spilloverPercent)) {
    return 'undefined';
  }
  if (isPrimary) return 'low';
  if (spilloverPercent < thresholds.lowMax) return 'low';
  if (spilloverPercent < thresholds.reviewMax) return 'review';
  if (spilloverPercent < thresholds.moderateMax) return 'moderate';
  if (spilloverPercent < thresholds.highMax) return 'high';
  return 'very-high';
}

function explainSpilloverCause(
  donorName: string,
  primaryCh: OpticalChannelConfig,
  receiverCh: OpticalChannelConfig,
  calc: ChannelDyeCalculation,
  spilloverPercent: number | null,
  isPrimary: boolean,
  enableSimultaneous: boolean,
): string {
  if (isPrimary) {
    return `Primary detection channel (${primaryCh.name}) for ${donorName}: Ex eff ${(calc.excitationEfficiency * 100).toFixed(1)}%, Em collection ${(calc.detectorWeightedEmission * 100).toFixed(1)}%.`;
  }
  if (spilloverPercent === null) {
    return `Undefined spillover: primary channel ${primaryCh.name} predicted signal is zero or below detection threshold.`;
  }
  if (spilloverPercent > 100) {
    return `Unintended channel ${receiverCh.name} detects ${donorName} more strongly (${spilloverPercent.toFixed(1)}%) than assigned primary channel ${primaryCh.name}. Reassign primary channel or change fluorophore.`;
  }
  const exPct = (calc.excitationEfficiency * 100).toFixed(1);
  const emPct = (calc.detectorWeightedEmission * 100).toFixed(1);
  const modeNote =
    enableSimultaneous && receiverCh.simultaneousGroupId
      ? ` under simultaneous group "${receiverCh.simultaneousGroupId}"`
      : '';
  if (calc.excitationEfficiency > 0.25 && calc.detectorWeightedEmission > 0.15) {
    return `${donorName} experiences both strong cross-excitation (${exPct}% at ${receiverCh.excitationCenterNm} nm${modeNote}) and substantial emission overlap (${emPct}% in ${receiverCh.emissionCenterNm}/${receiverCh.emissionBandwidthNm} nm).`;
  }
  if (calc.excitationEfficiency > 0.25) {
    return `Primarily driven by cross-excitation of ${donorName} by ${receiverCh.name} excitation (${exPct}% at ${receiverCh.excitationCenterNm} nm${modeNote}) with ${emPct}% emission tail collection.`;
  }
  if (calc.detectorWeightedEmission > 0.15) {
    return `Emission spectrum of ${donorName} overlaps ${receiverCh.name} detector (${emPct}%), partially mitigated by lower cross-excitation (${exPct}%${modeNote}).`;
  }
  return `Minor tail overlap (${spilloverPercent.toFixed(2)}%): Ex ${exPct}%, Em ${emPct}% in ${receiverCh.name}.`;
}

export interface SpilloverRowInput {
  fluorophore: FluorophoreRecord;
  stateId?: string | null;
  primaryChannelId: string;
}

/**
 * Compute directional spectral spillover matrix:
 * Spillover(i, j) = 100 * predictedSignal(i, j) / predictedSignal(i, primary(i))
 * Values > 100% are preserved without clipping.
 * Zero or below-threshold primary signals are flagged as undefined.
 */
export function calculateDirectionalSpilloverMatrix(
  entries: SpilloverRowInput[],
  profile: MicroscopeProfile,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  thresholds: SpilloverThresholds = DEFAULT_SPILLOVER_THRESHOLDS,
): SpilloverMatrixResult {
  const activeChannels = profile.channels.filter((c) => c.enabled);
  const channelMap = new Map(profile.channels.map((c) => [c.id, c]));
  const assumptionsSet = new Set<string>();
  const rows: SpilloverMatrixResult['rows'] = [];
  const conflicts: SpilloverMatrixResult['conflicts'] = [];

  for (const entry of entries) {
    const primaryCh = channelMap.get(entry.primaryChannelId) || activeChannels[0];
    if (!primaryCh) continue;

    const calcsByChannel = new Map<string, ChannelDyeCalculation>();
    for (const ch of activeChannels) {
      const calc = calculateDyeInChannel(
        entry.fluorophore,
        ch,
        activeChannels,
        options,
        entry.stateId,
      );
      calcsByChannel.set(ch.id, calc);
      for (const a of calc.assumptions) assumptionsSet.add(a);
    }

    // Also compute primary channel if it happened to be disabled
    if (!calcsByChannel.has(primaryCh.id)) {
      const primCalc = calculateDyeInChannel(
        entry.fluorophore,
        primaryCh,
        activeChannels,
        options,
        entry.stateId,
      );
      calcsByChannel.set(primaryCh.id, primCalc);
    }

    const primaryCalc = calcsByChannel.get(primaryCh.id)!;
    const primarySignal = primaryCalc.predictedRelativeSignal;
    const primaryUndefined =
      !primaryCalc.isQuantitativeValid || primarySignal <= options.detectionThreshold;

    const cells: SpilloverCell[] = activeChannels.map((ch) => {
      const calc = calcsByChannel.get(ch.id)!;
      const isPrimary = ch.id === primaryCh.id;
      const spilloverPercent = primaryUndefined
        ? null
        : (100 * calc.predictedRelativeSignal) / primarySignal;
      const exceeds100Percent = spilloverPercent !== null && spilloverPercent > 100;
      const severity = classifySpilloverSeverity(spilloverPercent, isPrimary, thresholds);
      const explanation = explainSpilloverCause(
        entry.fluorophore.name,
        primaryCh,
        ch,
        calc,
        spilloverPercent,
        isPrimary,
        options.enableSimultaneousGroups,
      );

      if (!isPrimary && (severity === 'moderate' || severity === 'high' || severity === 'very-high' || severity === 'undefined')) {
        conflicts.push({
          severity,
          donorFluorophoreId: entry.fluorophore.id,
          donorName: entry.fluorophore.name,
          donorPrimaryChannelId: primaryCh.id,
          receiverChannelId: ch.id,
          receiverChannelName: ch.name,
          spilloverPercent,
          cause: explanation,
        });
      }

      return {
        donorFluorophoreId: entry.fluorophore.id,
        donorName: entry.fluorophore.name,
        donorPrimaryChannelId: primaryCh.id,
        receiverChannelId: ch.id,
        receiverChannelName: ch.name,
        isPrimary,
        spilloverPercent,
        predictedSignal: calc.predictedRelativeSignal,
        primarySignal,
        excitationEfficiency: calc.excitationEfficiency,
        emissionCollectionEfficiency: calc.detectorWeightedEmission,
        severity,
        isUndefinedPrimary: primaryUndefined,
        exceeds100Percent,
        explanation,
      };
    });

    rows.push({
      fluorophoreId: entry.fluorophore.id,
      fluorophoreName: entry.fluorophore.name,
      stateId: primaryCalc.stateId,
      primaryChannelId: primaryCh.id,
      primaryChannelName: primaryCh.name,
      primarySignal,
      primaryUndefined,
      cells,
    });
  }

  return {
    channels: activeChannels,
    rows,
    thresholds,
    assumptions: Array.from(assumptionsSet),
    conflicts,
  };
}

/**
 * Compute biological contamination estimates across all markers in a panel
 * within the same imaging round.
 *
 * Clearly distinguishes user-specified intensity estimates from abundance-scenario assumptions.
 */
export function calculateBiologicalContamination(
  markers: PanelMarker[],
  fluorophoreMap: Map<string, FluorophoreRecord>,
  profile: MicroscopeProfile,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  scenarioOverride: 'marker-abundance' | 'low' | 'medium' | 'high' = 'marker-abundance',
): BiologicalContaminationSummary[] {
  const activeChannels = profile.channels.filter((c) => c.enabled);
  const channelMap = new Map(profile.channels.map((c) => [c.id, c]));

  const scenarioScale: Record<'low' | 'medium' | 'high', number> = {
    low: 0.4,
    medium: 1.0,
    high: 2.5,
  };

  // Precompute intended primary signal for each marker
  const markerInfo = markers
    .filter((m) => m.fluorophoreId && m.assignedChannelId)
    .map((m) => {
      const fl = fluorophoreMap.get(m.fluorophoreId!);
      const ch = channelMap.get(m.assignedChannelId!);
      if (!fl || !ch) return null;

      const primaryCalc = calculateDyeInChannel(
        fl,
        ch,
        activeChannels,
        options,
        m.fluorophoreStateId,
      );

      const abundanceFactor =
        scenarioOverride === 'marker-abundance'
          ? ABUNDANCE_PLANNING_MULTIPLIERS[m.abundance]
          : scenarioScale[scenarioOverride];
      const dolFactor = m.degreeOfLabeling !== null && m.degreeOfLabeling > 0 ? m.degreeOfLabeling / 3 : 1.0;

      const intendedSignal =
        m.estimatedPrimaryIntensity !== null && m.estimatedPrimaryIntensity >= 0
          ? m.estimatedPrimaryIntensity
          : primaryCalc.predictedRelativeSignal * abundanceFactor * m.stainingEfficiency * dolFactor;

      return {
        marker: m,
        fluorophore: fl,
        channel: ch,
        primaryCalc,
        intendedSignal,
        scenarioLabel:
          m.estimatedPrimaryIntensity !== null
            ? ('user-specified' as const)
            : scenarioOverride === 'marker-abundance'
              ? ('medium' as const)
              : scenarioOverride,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return markerInfo.map((receiver) => {
    const donors: BiologicalContaminationCell[] = [];
    let totalContaminationSignal = 0;

    for (const donor of markerInfo) {
      if (donor.marker.id === receiver.marker.id) continue;
      // Only cross-contaminate markers acquired in the SAME imaging round
      if (donor.marker.imagingRound !== receiver.marker.imagingRound) continue;

      const donorInReceiverCh = calculateDyeInChannel(
        donor.fluorophore,
        receiver.channel,
        activeChannels,
        options,
        donor.marker.fluorophoreStateId,
      );

      let contaminatingSignal = 0;
      if (
        donor.primaryCalc.isQuantitativeValid &&
        donor.primaryCalc.predictedRelativeSignal > options.detectionThreshold
      ) {
        const spilloverFraction =
          donorInReceiverCh.predictedRelativeSignal / donor.primaryCalc.predictedRelativeSignal;
        contaminatingSignal = donor.intendedSignal * spilloverFraction;
      }

      totalContaminationSignal += contaminatingSignal;

      const contaminationPercentOfTarget =
        receiver.intendedSignal > options.detectionThreshold
          ? (100 * contaminatingSignal) / receiver.intendedSignal
          : null;

      let riskLevel: BiologicalContaminationCell['riskLevel'] = 'low';
      if (contaminationPercentOfTarget === null || contaminationPercentOfTarget >= 25) {
        riskLevel = 'critical';
      } else if (contaminationPercentOfTarget >= 10) {
        riskLevel = 'high';
      } else if (contaminationPercentOfTarget >= 3) {
        riskLevel = 'moderate';
      }

      const sameCompartment =
        donor.marker.subcellularLocalization.trim().toLowerCase() !== '' &&
        donor.marker.subcellularLocalization.trim().toLowerCase() ===
          receiver.marker.subcellularLocalization.trim().toLowerCase();

      const colocalizationImpact =
        sameCompartment && (contaminationPercentOfTarget ?? 0) >= 3
          ? `High colocalization distortion risk: both ${donor.marker.targetProtein} and ${receiver.marker.targetProtein} localize to ${receiver.marker.subcellularLocalization}.`
          : (contaminationPercentOfTarget ?? 0) >= 10
            ? `Significant false-positive bleed-through (${(contaminationPercentOfTarget ?? 0).toFixed(1)}% of intended target).`
            : 'Minimal predicted colocalization impact under current assumptions.';

      donors.push({
        donorMarkerId: donor.marker.id,
        donorTarget: donor.marker.targetProtein,
        donorFluorophoreName: donor.fluorophore.name,
        receiverMarkerId: receiver.marker.id,
        receiverTarget: receiver.marker.targetProtein,
        receiverChannelId: receiver.channel.id,
        receiverChannelName: receiver.channel.name,
        donorContaminatingSignal: contaminatingSignal,
        receiverIntendedSignal: receiver.intendedSignal,
        contaminationPercentOfTarget,
        riskLevel,
        colocalizationImpact,
        scenario: donor.scenarioLabel,
      });
    }

    const totalContaminationPercent =
      receiver.intendedSignal > options.detectionThreshold
        ? (100 * totalContaminationSignal) / receiver.intendedSignal
        : null;

    const backgroundTotal = receiver.marker.autofluorescenceBaseline + totalContaminationSignal;
    const expectedSignalToBackground =
      backgroundTotal > 1e-9
        ? receiver.intendedSignal / backgroundTotal
        : receiver.intendedSignal > 0
          ? 999
          : 0;

    let falsePositiveRisk: BiologicalContaminationSummary['falsePositiveRisk'] = 'low';
    if (totalContaminationPercent === null || totalContaminationPercent >= 25) {
      falsePositiveRisk = 'critical';
    } else if (totalContaminationPercent >= 10) {
      falsePositiveRisk = 'high';
    } else if (totalContaminationPercent >= 3) {
      falsePositiveRisk = 'moderate';
    }

    const colocDonors = donors.filter((d) =>
      d.colocalizationImpact.startsWith('High colocalization'),
    );

    return {
      markerId: receiver.marker.id,
      targetProtein: receiver.marker.targetProtein,
      channelId: receiver.channel.id,
      channelName: receiver.channel.name,
      intendedSignal: receiver.intendedSignal,
      totalContaminationSignal,
      autofluorescenceSignal: receiver.marker.autofluorescenceBaseline,
      totalContaminationPercent,
      expectedSignalToBackground,
      falsePositiveRisk,
      colocalizationWarning: colocDonors.length
        ? colocDonors.map((d) => d.colocalizationImpact).join(' ')
        : null,
      donors,
      isPredictedEstimate: true,
    };
  });
}

/**
 * Evaluate all scientific, optical, biological, and reagent compatibility rules for a multiplex panel.
 *
 * Important rule: NEVER flags direct-conjugated primary antibodies solely for sharing the same host species.
 */
export function evaluatePanelConflicts(
  markers: PanelMarker[],
  fluorophoreMap: Map<string, FluorophoreRecord>,
  profile: MicroscopeProfile,
  options: SpectralEngineOptions = DEFAULT_ENGINE_OPTIONS,
  thresholds: SpilloverThresholds = DEFAULT_SPILLOVER_THRESHOLDS,
): {
  issues: PanelIssue[];
  spilloverByRound: Map<number, SpilloverMatrixResult>;
  contamination: BiologicalContaminationSummary[];
} {
  const issues: PanelIssue[] = [];
  const channelMap = new Map(profile.channels.map((c) => [c.id, c]));
  const activeChannels = profile.channels.filter((c) => c.enabled);

  // Group markers by imaging round
  const rounds = new Map<number, PanelMarker[]>();
  for (const m of markers) {
    const r = m.imagingRound || 1;
    if (!rounds.has(r)) rounds.set(r, []);
    rounds.get(r)!.push(m);
  }

  const spilloverByRound = new Map<number, SpilloverMatrixResult>();

  for (const [round, roundMarkers] of rounds.entries()) {
    // 1. Multiple markers assigned to the same channel in the same round
    const byChannel = new Map<string, PanelMarker[]>();
    for (const m of roundMarkers) {
      if (!m.assignedChannelId) continue;
      if (!byChannel.has(m.assignedChannelId)) byChannel.set(m.assignedChannelId, []);
      byChannel.get(m.assignedChannelId)!.push(m);
    }

    for (const [chId, chMarkers] of byChannel.entries()) {
      const ch = channelMap.get(chId);
      if (!ch) {
        issues.push({
          id: `missing-ch-${round}-${chId}`,
          severity: 'error',
          category: 'unavailable-channel',
          markerIds: chMarkers.map((m) => m.id),
          channelIds: [chId],
          title: `Unknown channel assigned (Round ${round})`,
          detail: `Assigned channel ID "${chId}" does not exist in active microscope profile "${profile.name}".`,
        });
        continue;
      }
      if (!ch.enabled) {
        issues.push({
          id: `disabled-ch-${round}-${chId}`,
          severity: 'error',
          category: 'unavailable-channel',
          markerIds: chMarkers.map((m) => m.id),
          channelIds: [chId],
          title: `Unavailable/disabled channel "${ch.name}" (Round ${round})`,
          detail: `${chMarkers.map((m) => m.targetProtein).join(', ')} assigned to disabled channel ${ch.name}. Enable the channel or reassign.`,
        });
      }
      if (chMarkers.length > 1) {
        issues.push({
          id: `dup-ch-${round}-${chId}`,
          severity: 'error',
          category: 'channel-conflict',
          markerIds: chMarkers.map((m) => m.id),
          channelIds: [chId],
          title: `Multiple markers in channel ${ch.name} (Round ${round})`,
          detail: `${chMarkers.map((m) => m.targetProtein).join(' and ')} are both assigned to ${ch.name} in Round ${round}. Move one to another channel or sequential imaging round.`,
        });
      }
      if (ch.hardwareAnnotation) {
        issues.push({
          id: `hw-note-${round}-${chId}`,
          severity: 'info',
          category: 'hardware-annotation',
          markerIds: chMarkers.map((m) => m.id),
          channelIds: [chId],
          title: `Hardware verification note for ${ch.name}`,
          detail: ch.hardwareAnnotation,
        });
      }
    }

    // 2. Mutually exclusive channels used in the same round
    const usedChannelIds = new Set(Array.from(byChannel.keys()));
    const reportedPairs = new Set<string>();
    for (const chId of usedChannelIds) {
      const ch = channelMap.get(chId);
      if (!ch) continue;
      for (const exclId of ch.mutuallyExclusiveWith) {
        if (usedChannelIds.has(exclId)) {
          const pairKey = [chId, exclId].sort().join('::');
          if (reportedPairs.has(pairKey)) continue;
          reportedPairs.add(pairKey);
          const other = channelMap.get(exclId);
          issues.push({
            id: `mutex-${round}-${pairKey}`,
            severity: 'error',
            category: 'mutually-exclusive',
            markerIds: [
              ...(byChannel.get(chId) || []).map((m) => m.id),
              ...(byChannel.get(exclId) || []).map((m) => m.id),
            ],
            channelIds: [chId, exclId],
            title: `Mutually exclusive optical configurations in Round ${round}: ${ch.name} vs ${other?.name || exclId}`,
            detail: `Channels ${ch.name} and ${other?.name || exclId} are marked mutually exclusive in "${profile.name}". Separate them into different imaging rounds or choose compatible channels.`,
          });
        }
      }
    }

    // Warn when default 7-channel / 8-fluorophore config uses all 8 channels in one round
    if (profile.id === 'custom-hci-7ch-8fl' && usedChannelIds.size >= 8) {
      issues.push({
        id: `eight-ch-caveat-${round}`,
        severity: 'warning',
        category: 'hardware-annotation',
        markerIds: roundMarkers.map((m) => m.id),
        channelIds: Array.from(usedChannelIds),
        title: `All 8 listed configurations scheduled in Round ${round}`,
        detail:
          'The supplied specification sheet lists 7 channels / 8 fluorophore configurations (with unresolved CFP* and YFP* annotations) and does NOT establish that all 8 can be acquired independently in one sequence.',
      });
    }

    // 3. Per-marker optical efficiency, data completeness, and live/fixed compatibility
    const spilloverInputs: SpilloverRowInput[] = [];
    for (const m of roundMarkers) {
      const fl = m.fluorophoreId ? fluorophoreMap.get(m.fluorophoreId) : undefined;
      const ch = m.assignedChannelId ? channelMap.get(m.assignedChannelId) : undefined;
      if (!fl) continue;

      if (fl.dataCompleteness === 'peak-only' || fl.isSyntheticEstimate) {
        issues.push({
          id: `peak-only-${m.id}`,
          severity: 'warning',
          category: 'data-completeness',
          markerIds: [m.id],
          channelIds: ch ? [ch.id] : [],
          title: `Peak-only spectrum for ${m.targetProtein} (${fl.name})`,
          detail: `${fl.name} lacks a full measured excitation/emission spectrum and is excluded from validated quantitative spillover calculations. Import a measured CSV spectrum to enable quantitative analysis.`,
        });
      } else if (ch) {
        spilloverInputs.push({
          fluorophore: fl,
          stateId: m.fluorophoreStateId,
          primaryChannelId: ch.id,
        });

        const calc = calculateDyeInChannel(fl, ch, activeChannels, options, m.fluorophoreStateId);
        if (calc.excitationEfficiency < 0.05) {
          issues.push({
            id: `ex-err-${m.id}`,
            severity: 'error',
            category: 'excitation-efficiency',
            markerIds: [m.id],
            channelIds: [ch.id],
            title: `Inefficient excitation for ${m.targetProtein} (${fl.name}) in ${ch.name}`,
            detail: `Predicted excitation efficiency is only ${(calc.excitationEfficiency * 100).toFixed(1)}% under ${ch.name} (${ch.excitationCenterNm} nm).`,
          });
        } else if (calc.excitationEfficiency < 0.15) {
          issues.push({
            id: `ex-warn-${m.id}`,
            severity: 'warning',
            category: 'excitation-efficiency',
            markerIds: [m.id],
            channelIds: [ch.id],
            title: `Suboptimal excitation for ${m.targetProtein} (${fl.name}) in ${ch.name}`,
            detail: `Predicted excitation efficiency is ${(calc.excitationEfficiency * 100).toFixed(1)}%. Consider an alternative fluorophore better matched to ${ch.excitationCenterNm} nm.`,
          });
        }

        if (calc.detectorWeightedEmission < 0.05) {
          issues.push({
            id: `em-err-${m.id}`,
            severity: 'error',
            category: 'emission-collection',
            markerIds: [m.id],
            channelIds: [ch.id],
            title: `Very poor emission collection for ${m.targetProtein} (${fl.name}) in ${ch.name}`,
            detail: `Only ${(calc.detectorWeightedEmission * 100).toFixed(1)}% of ${fl.name} emission passes through ${ch.name} (${ch.emissionCenterNm}/${ch.emissionBandwidthNm} nm).`,
          });
        } else if (calc.detectorWeightedEmission < 0.15) {
          issues.push({
            id: `em-warn-${m.id}`,
            severity: 'warning',
            category: 'emission-collection',
            markerIds: [m.id],
            channelIds: [ch.id],
            title: `Low emission collection for ${m.targetProtein} (${fl.name}) in ${ch.name}`,
            detail: `${fl.name} collects ${(calc.detectorWeightedEmission * 100).toFixed(1)}% of emission through ${ch.emissionCenterNm}/${ch.emissionBandwidthNm} nm. Evaluate red- or blue-shifted alternatives.`,
          });
        }

        const state = getFluorophoreState(fl, m.fluorophoreStateId);
        if (state && fl.states.length > 1) {
          issues.push({
            id: `multistate-${m.id}`,
            severity: 'info',
            category: 'data-completeness',
            markerIds: [m.id],
            channelIds: [ch.id],
            title: `Multi-state fluorophore: ${fl.name} (${state.name})`,
            detail: `${fl.name} has ${fl.states.length} spectral states (${fl.states.map((s) => s.name).join(', ')}). Verify spillover for all relevant biological/photoconverted states.`,
          });
        }
      }

      // Live-cell / fixation compatibility checks
      const isFixed = m.assayMode === 'fixed-cell' || m.assayMode === 'organoid-fixed';
      const isLive = m.assayMode === 'live-cell' || m.assayMode === 'organoid-live';
      if (isFixed && fl.fixationCompatible === 'no') {
        issues.push({
          id: `fix-incompat-${m.id}`,
          severity: 'error',
          category: 'fixation-live-compatibility',
          markerIds: [m.id],
          channelIds: ch ? [ch.id] : [],
          title: `Non-fixable probe ${fl.name} in fixed-cell workflow (${m.targetProtein})`,
          detail: `${fl.name} is generally incompatible with aldehyde fixation/permeabilization. Image live before fixation or select a fixable alternative.`,
        });
      }
      if (isLive && fl.liveCellCompatible === 'no') {
        issues.push({
          id: `live-incompat-${m.id}`,
          severity: 'error',
          category: 'fixation-live-compatibility',
          markerIds: [m.id],
          channelIds: ch ? [ch.id] : [],
          title: `Live-cell incompatibility: ${fl.name} (${m.targetProtein})`,
          detail: `${fl.name} is marked incompatible with live-cell imaging.`,
        });
      }
    }

    // Check mixing live-only probes with fixed-cell antibodies in the same imaging round
    const hasFixedMarkers = roundMarkers.some(
      (m) => m.assayMode === 'fixed-cell' || m.assayMode === 'organoid-fixed',
    );
    const hasLiveOnlyProbes = roundMarkers.some((m) => {
      const fl = m.fluorophoreId ? fluorophoreMap.get(m.fluorophoreId) : null;
      return (m.assayMode === 'live-cell' || m.assayMode === 'organoid-live') && fl?.fixationCompatible === 'no';
    });
    if (hasFixedMarkers && hasLiveOnlyProbes) {
      issues.push({
        id: `mixed-live-fixed-${round}`,
        severity: 'warning',
        category: 'fixation-live-compatibility',
        markerIds: roundMarkers.map((m) => m.id),
        channelIds: [],
        title: `Mixed live-only probes and fixed-cell antibodies in Round ${round}`,
        detail:
          'Non-fixable live-cell probes cannot be imaged simultaneously after fixation with intracellular antibodies. Split into live imaging (Round 1) followed by fixation/IF (Round 2).',
      });
    }

    // 4. Indirect staining host-species cross-reactivity check
    // CRITICAL RULE: Do NOT flag direct-conjugated primary antibodies solely because they share host species!
    const indirectMarkers = roundMarkers.filter((m) => m.stainingType === 'indirect-secondary');
    const indirectByHost = new Map<string, PanelMarker[]>();
    for (const m of indirectMarkers) {
      const host = m.hostSpecies.trim().toLowerCase();
      if (!host) continue;
      if (!indirectByHost.has(host)) indirectByHost.set(host, []);
      indirectByHost.get(host)!.push(m);
    }
    for (const [host, hostMarkers] of indirectByHost.entries()) {
      if (hostMarkers.length > 1) {
        // Check if distinct mouse IgG isotypes (e.g. IgG1 vs IgG2a) mitigate cross-reactivity
        const isotypes = hostMarkers.map((m) => m.isotype.trim().toLowerCase()).filter(Boolean);
        const allDistinctMouseIsotypes =
          host === 'mouse' &&
          isotypes.length === hostMarkers.length &&
          new Set(isotypes).size === hostMarkers.length;
        issues.push({
          id: `indirect-host-${round}-${host}`,
          severity: allDistinctMouseIsotypes ? 'warning' : 'error',
          category: 'indirect-cross-reactivity',
          markerIds: hostMarkers.map((m) => m.id),
          channelIds: hostMarkers.map((m) => m.assignedChannelId || '').filter(Boolean),
          title: allDistinctMouseIsotypes
            ? `Same host (mouse) indirect antibodies with distinct isotypes (Round ${round})`
            : `Duplicate host species (${host}) in indirect staining (Round ${round})`,
          detail: allDistinctMouseIsotypes
            ? `${hostMarkers.map((m) => `${m.targetProtein} (${m.isotype})`).join(', ')} share mouse host; ensure strictly isotype-specific secondary antibodies are used.`
            : `${hostMarkers.map((m) => m.targetProtein).join(' and ')} both use indirect secondary staining against ${host} host primary antibodies, risking secondary antibody cross-reactivity. Switch one to a direct conjugate or different host species.`,
        });
      }
    }

    // Also warn if an indirect secondary targets the same host species as a direct-conjugated primary in the same round
    for (const ind of indirectMarkers) {
      const indHost = ind.hostSpecies.trim().toLowerCase();
      if (!indHost) continue;
      const sameHostDirects = roundMarkers.filter(
        (m) =>
          m.stainingType === 'direct-conjugate' &&
          m.hostSpecies.trim().toLowerCase() === indHost,
      );
      if (sameHostDirects.length > 0) {
        issues.push({
          id: `indirect-vs-direct-host-${round}-${ind.id}`,
          severity: 'warning',
          category: 'indirect-cross-reactivity',
          markerIds: [ind.id, ...sameHostDirects.map((m) => m.id)],
          channelIds: [ind.assignedChannelId || ''].filter(Boolean),
          title: `Secondary antibody cross-reactivity risk with same-host direct conjugate (${indHost})`,
          detail: `Indirect secondary for ${ind.targetProtein} (anti-${indHost}) may bind direct-conjugated ${sameHostDirects.map((m) => m.targetProtein).join(', ')} (${indHost}) unless indirect staining is completed and blocked with excess ${indHost} serum prior to adding direct conjugates.`,
        });
      }
    }

    // 5. Directional spillover matrix for this round
    if (spilloverInputs.length > 0) {
      const spMatrix = calculateDirectionalSpilloverMatrix(
        spilloverInputs,
        profile,
        options,
        thresholds,
      );
      spilloverByRound.set(round, spMatrix);

      for (const c of spMatrix.conflicts) {
        // Flag spillover into channels actually USED by another marker in this round as higher severity
        const receivers = byChannel.get(c.receiverChannelId) || [];
        if (receivers.length === 0 && c.severity !== 'very-high' && c.severity !== 'undefined') {
          continue;
        }
        const donorMarker = roundMarkers.find(
          (m) => m.fluorophoreId === c.donorFluorophoreId && m.assignedChannelId === c.donorPrimaryChannelId,
        );
        const sev: PanelIssue['severity'] =
          c.severity === 'undefined' || c.severity === 'very-high' || (c.severity === 'high' && receivers.length > 0)
            ? 'error'
            : 'warning';
        issues.push({
          id: `sp-${round}-${c.donorFluorophoreId}-${c.receiverChannelId}`,
          severity: sev,
          category: 'spectral-spillover',
          markerIds: [donorMarker?.id, ...receivers.map((r) => r.id)].filter(Boolean) as string[],
          channelIds: [c.donorPrimaryChannelId, c.receiverChannelId],
          title:
            c.spilloverPercent === null
              ? `Undefined spillover: ${c.donorName} has zero primary signal`
              : `${c.spilloverPercent.toFixed(1)}% directional spillover: ${c.donorName} → ${c.receiverChannelName}${receivers.length ? ` (${receivers.map((r) => r.targetProtein).join(', ')})` : ''}`,
          detail: c.cause,
        });
      }
    }
  }

  // 6. Biological contamination model across panel
  const contamination = calculateBiologicalContamination(markers, fluorophoreMap, profile, options);
  for (const summary of contamination) {
    if (summary.falsePositiveRisk === 'critical' || summary.falsePositiveRisk === 'high') {
      const topDonor = [...summary.donors].sort(
        (a, b) => (b.contaminationPercentOfTarget ?? 0) - (a.contaminationPercentOfTarget ?? 0),
      )[0];
      issues.push({
        id: `bio-contam-${summary.markerId}`,
        severity: summary.falsePositiveRisk === 'critical' ? 'error' : 'warning',
        category: 'biological-contamination',
        markerIds: [summary.markerId, topDonor?.donorMarkerId].filter(Boolean) as string[],
        channelIds: [summary.channelId],
        title: `Bright-marker contamination risk on ${summary.targetProtein} (${summary.totalContaminationPercent?.toFixed(1) ?? 'N/A'}% of target)`,
        detail: `Predicted total biological contamination into ${summary.targetProtein} (${summary.channelName}) is ${summary.totalContaminationPercent?.toFixed(1) ?? 'undefined'}% (est. S/B ${summary.expectedSignalToBackground?.toFixed(2) ?? 'N/A'}). Major donor: ${topDonor?.donorTarget || 'unknown'} (${topDonor?.donorFluorophoreName || ''}). ${summary.colocalizationWarning || ''}`,
      });
    }
  }

  return { issues, spilloverByRound, contamination };
}
