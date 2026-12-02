import type { CalibrationControlRow, CalibrationProfile } from '@/types';

export interface ParsedCalibrationTable {
  format: 'harmony-txt' | 'incarta-csv' | 'generic-csv';
  channels: string[];
  rows: CalibrationControlRow[];
  warnings: string[];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? 0.5 * (sorted[mid - 1] + sorted[mid]) : sorted[mid];
}

/**
 * Robust Theil-Sen / median-ratio slope estimation across multiple single-stain intensity replicates:
 * estimates y ≈ slope * x while resisting outlier wells/objects.
 */
export function robustZeroInterceptSlope(xs: number[], ys: number[]): {
  slope: number;
  ci95Low: number;
  ci95High: number;
  residualRms: number;
} {
  const validPairs: Array<[number, number]> = [];
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i]) && xs[i] > 1e-6) {
      validPairs.push([xs[i], ys[i]]);
    }
  }
  if (validPairs.length === 0) {
    return { slope: 0, ci95Low: 0, ci95High: 0, residualRms: 0 };
  }
  const ratios = validPairs.map(([x, y]) => y / x).sort((a, b) => a - b);
  const slope = median(ratios);

  // MAD-based robust spread estimate
  const absDevs = ratios.map((r) => Math.abs(r - slope));
  const mad = median(absDevs) * 1.4826;
  const se = ratios.length > 1 ? mad / Math.sqrt(ratios.length) : 0;
  const ci95Low = slope - 1.96 * se;
  const ci95High = slope + 1.96 * se;

  const sqErr = validPairs.reduce((acc, [x, y]) => acc + (y - slope * x) ** 2, 0);
  const residualRms = Math.sqrt(sqErr / validPairs.length);

  return { slope, ci95Low, ci95High, residualRms };
}

/**
 * Parse Harmony TXT (tab-delimited, optional [Data] section header), IN Carta CSV,
 * or generic CSV single-stain calibration tables.
 *
 * Expected columns:
 *  - Control / Condition / Fluorophore / Compound / Sample column
 *  - Optional PrimaryChannel column (inferred from max background-corrected signal if absent)
 *  - Numeric intensity columns for each detection channel
 */
export function parseCalibrationFile(
  rawText: string,
  saturationThreshold = 65000,
): ParsedCalibrationTable {
  const warnings: string[] = [];
  let lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  let format: ParsedCalibrationTable['format'] = 'generic-csv';
  const dataMarkerIdx = lines.findIndex((l) => /^\[Data\]/i.test(l.trim()));
  if (dataMarkerIdx >= 0) {
    format = 'harmony-txt';
    lines = lines.slice(dataMarkerIdx + 1);
  } else if (lines[0]?.includes('\t')) {
    format = 'harmony-txt';
  } else if (/in\s*carta|well\s*name|target\s*name/i.test(lines[0] || '')) {
    format = 'incarta-csv';
  }

  if (lines.length < 2) {
    return {
      format,
      channels: [],
      rows: [],
      warnings: ['File contains fewer than 2 non-empty rows; unable to parse calibration table.'],
    };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));

  const controlColIdx = headers.findIndex((h) =>
    /^(control|condition|fluorophore|stain|dye|sample|compound|marker)/i.test(h),
  );
  const primaryColIdx = headers.findIndex((h) => /^(primary|primary.?channel|channel)/i.test(h));
  const ignoreMetaRegex = /^(row|col|column|well|field|plate|object|cell|id|plane|time|replicate|concentration|dilution)$/i;

  const numericColIndices: number[] = [];
  const sampleRow = lines[1].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
  for (let i = 0; i < headers.length; i++) {
    if (i === controlColIdx || i === primaryColIdx) continue;
    if (ignoreMetaRegex.test(headers[i])) continue;
    const val = Number(sampleRow[i]);
    if (Number.isFinite(val)) {
      numericColIndices.push(i);
    }
  }

  if (numericColIndices.length < 2) {
    warnings.push('Fewer than 2 numeric fluorescence intensity channel columns were detected.');
  }

  const channels = numericColIndices.map((idx) => headers[idx]);
  const rows: CalibrationControlRow[] = [];

  for (let r = 1; r < lines.length; r++) {
    const parts = lines[r].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (parts.length < Math.max(2, numericColIndices.length)) continue;

    const controlName =
      controlColIdx >= 0 ? parts[controlColIdx] || `Row ${r}` : parts[0] || `Row ${r}`;
    const isUnstained = /unstained|blank|neg(ative)?|autofluor|background|dmso|control\s*only/i.test(
      controlName,
    );
    const intensitiesByChannel: Record<string, number> = {};
    const saturatedChannels: string[] = [];

    for (let k = 0; k < numericColIndices.length; k++) {
      const chName = channels[k];
      const num = Number(parts[numericColIndices[k]]);
      if (!Number.isFinite(num)) continue;
      intensitiesByChannel[chName] = num;
      if (num >= saturationThreshold) {
        saturatedChannels.push(chName);
      }
    }

    const explicitPrimary = primaryColIdx >= 0 ? parts[primaryColIdx] : '';
    const primaryChannelName =
      explicitPrimary && channels.includes(explicitPrimary)
        ? explicitPrimary
        : Object.entries(intensitiesByChannel).sort((a, b) => b[1] - a[1])[0]?.[0] || channels[0] || '';

    rows.push({
      controlName,
      isUnstained,
      fluorophoreName: isUnstained ? 'Unstained' : controlName,
      primaryChannelName,
      intensitiesByChannel,
      saturatedChannels,
    });
  }

  return { format, channels, rows, warnings };
}

/**
 * Compute an empirical spillover calibration profile from single-stain and unstained controls.
 */
export function buildEmpiricalCalibrationProfile(
  parsed: ParsedCalibrationTable,
  metadata: {
    name: string;
    instrumentName: string;
    microscopeProfileId: string;
    objective: string;
    acquisitionDate: string;
    exposureSummary: string;
    gainSummary: string;
    plateFormat: '96-well' | '384-well' | 'generic';
    sourceFileName: string;
    minPrimaryDenominator?: number;
  },
): CalibrationProfile {
  const warnings: string[] = [...parsed.warnings];
  const channels = parsed.channels;
  const minDenom = metadata.minPrimaryDenominator ?? 25;

  // 1. Estimate autofluorescence baseline from unstained controls (median per channel)
  const unstainedRows = parsed.rows.filter((r) => r.isUnstained);
  const unstainedBaseline: Record<string, number> = {};
  if (unstainedRows.length === 0) {
    warnings.push(
      'No unstained control rows detected; background autofluorescence baseline assumed 0. Include unstained wells for accurate spillover calibration.',
    );
    for (const ch of channels) unstainedBaseline[ch] = 0;
  } else {
    for (const ch of channels) {
      unstainedBaseline[ch] = median(
        unstainedRows
          .map((r) => r.intensitiesByChannel[ch])
          .filter((v) => Number.isFinite(v)),
      );
    }
  }

  // 2. Group single-stain rows by fluorophore name
  const stainedRows = parsed.rows.filter((r) => !r.isUnstained);
  const byDye = new Map<string, CalibrationControlRow[]>();
  for (const row of stainedRows) {
    if (!byDye.has(row.fluorophoreName)) byDye.set(row.fluorophoreName, []);
    byDye.get(row.fluorophoreName)!.push(row);
  }

  const fluorophores = Array.from(byDye.keys());
  const empiricalSpilloverMatrix: number[][] = [];
  const residuals: number[][] = [];

  // Mixing matrix M has shape [channels.length][fluorophores.length]
  // Column j is the normalized spectral signature of fluorophore j across all channels
  const mixingMatrix: number[][] = channels.map(() => fluorophores.map(() => 0));

  fluorophores.forEach((dyeName, dyeIdx) => {
    const group = byDye.get(dyeName)!;
    // Flag saturated wells
    const satCount = group.filter((r) => r.saturatedChannels.length > 0).length;
    if (satCount > 0) {
      warnings.push(
        `Saturated detector signal detected in ${satCount}/${group.length} control(s) for ${dyeName}; spillover coefficients may be overestimated.`,
      );
    }

    // Determine primary channel by highest median background-corrected signal (or explicit column)
    let primaryCh = group[0].primaryChannelName;
    if (!channels.includes(primaryCh)) {
      primaryCh = channels
        .map((ch) => ({
          ch,
          med: median(group.map((r) => (r.intensitiesByChannel[ch] ?? 0) - unstainedBaseline[ch])),
        }))
        .sort((a, b) => b.med - a.med)[0]?.ch || channels[0];
    }

    const xs = group.map((r) => Math.max(0, (r.intensitiesByChannel[primaryCh] ?? 0) - unstainedBaseline[primaryCh]));
    const medianPrimary = median(xs);
    if (medianPrimary < minDenom) {
      warnings.push(
        `Unreliable primary denominator for ${dyeName} in ${primaryCh} (median background-corrected intensity = ${medianPrimary.toFixed(1)} < ${minDenom}).`,
      );
    }

    const spilloverRow: number[] = [];
    const residualRow: number[] = [];

    channels.forEach((ch, chIdx) => {
      if (ch === primaryCh) {
        spilloverRow.push(100);
        residualRow.push(0);
        mixingMatrix[chIdx][dyeIdx] = 1.0;
        return;
      }
      const ys = group.map((r) =>
        Math.max(0, (r.intensitiesByChannel[ch] ?? 0) - unstainedBaseline[ch]),
      );
      const { slope, residualRms } = robustZeroInterceptSlope(xs, ys);
      spilloverRow.push(Math.round(slope * 10000) / 100); // percent
      residualRow.push(Math.round(residualRms * 100) / 100);
      mixingMatrix[chIdx][dyeIdx] = Math.max(0, slope);
    });

    empiricalSpilloverMatrix.push(spilloverRow);
    residuals.push(residualRow);
  });

  // Normalize each column of mixingMatrix to unit L1 sum (or primary=1 convention kept consistent)
  // Keeping primary-channel = 1.0 makes unmixed abundances directly interpretable in primary-channel intensity units!

  return {
    id: `cal-${Date.now()}`,
    name: metadata.name,
    instrumentName: metadata.instrumentName,
    microscopeProfileId: metadata.microscopeProfileId,
    objective: metadata.objective,
    acquisitionDate: metadata.acquisitionDate,
    exposureSummary: metadata.exposureSummary,
    gainSummary: metadata.gainSummary,
    plateFormat: metadata.plateFormat,
    sourceFileName: metadata.sourceFileName,
    channels,
    fluorophores,
    unstainedBaseline,
    empiricalSpilloverMatrix,
    mixingMatrix,
    residuals,
    warnings,
    createdAt: new Date().toISOString(),
  };
}
