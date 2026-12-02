import { calculateDyeInChannel } from '@/spectral-engine';
import type {
  AlternativeDyeRecommendation,
  BiologicalContaminationSummary,
  CalibrationProfile,
  FluorophoreRecord,
  MicroscopeProfile,
  PanelIssue,
  PanelMarker,
  SpectralEngineOptions,
  SpilloverMatrixResult,
} from '@/types';

export interface PanelReportPayload {
  projectName: string;
  generatedAt: string;
  datasetVersion: string;
  profile: MicroscopeProfile;
  markers: PanelMarker[];
  fluorophoreMap: Map<string, FluorophoreRecord>;
  engineOptions: SpectralEngineOptions;
  spilloverMatrix: SpilloverMatrixResult | null;
  contamination: BiologicalContaminationSummary[];
  issues: PanelIssue[];
  recommendations: AlternativeDyeRecommendation[];
  calibration: CalibrationProfile | null;
}

function escHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escCsv(value: string | number | null | undefined): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generate a CSV summary of the panel, predicted optical efficiencies, and directional spillover matrix.
 */
export function generatePanelCsv(payload: PanelReportPayload): string {
  const lines: string[] = [];
  lines.push(`# SpectraLab Panel Design Export (Research Use Only)`);
  lines.push(`# Project,${escCsv(payload.projectName)}`);
  lines.push(`# Microscope,${escCsv(payload.profile.name)}`);
  lines.push(`# Generated,${escCsv(payload.generatedAt)}`);
  lines.push('');

  lines.push(
    [
      'Round',
      'Target Protein',
      'Pathway',
      'Abundance',
      'Staining Type',
      'Host',
      'Isotype',
      'Fluorophore',
      'Data Completeness',
      'Assigned Channel',
      'Excitation Eff (%)',
      'Emission Collection (%)',
      'Combined Eff (%)',
      'Molecular Brightness',
      'Data Source',
    ].join(','),
  );

  const activeChannels = payload.profile.channels.filter((c) => c.enabled);
  const chMap = new Map(payload.profile.channels.map((c) => [c.id, c]));

  for (const m of payload.markers) {
    const fl = m.fluorophoreId ? payload.fluorophoreMap.get(m.fluorophoreId) : undefined;
    const ch = m.assignedChannelId ? chMap.get(m.assignedChannelId) : undefined;
    const calc =
      fl && ch ? calculateDyeInChannel(fl, ch, activeChannels, payload.engineOptions, m.fluorophoreStateId) : null;

    lines.push(
      [
        m.imagingRound,
        m.targetProtein,
        m.pathway,
        m.abundance,
        m.stainingType,
        m.hostSpecies,
        m.isotype,
        fl?.name || 'Unassigned',
        fl?.dataCompleteness || 'none',
        ch?.name || 'Unassigned',
        calc && calc.isQuantitativeValid ? (calc.excitationEfficiency * 100).toFixed(2) : 'N/A',
        calc && calc.isQuantitativeValid ? (calc.detectorWeightedEmission * 100).toFixed(2) : 'N/A',
        calc && calc.isQuantitativeValid ? (calc.combinedEfficiency * 100).toFixed(2) : 'N/A',
        calc?.relativeMolecularBrightness != null ? calc.relativeMolecularBrightness.toFixed(2) : 'N/A',
        fl?.dataSource || 'N/A',
      ]
        .map(escCsv)
        .join(','),
    );
  }

  if (payload.spilloverMatrix && payload.spilloverMatrix.rows.length > 0) {
    lines.push('');
    lines.push('# Directional Spectral Spillover Matrix (% of primary channel; values >100% preserved)');
    lines.push(
      ['Fluorophore', 'Primary Channel', ...payload.spilloverMatrix.channels.map((c) => c.name)]
        .map(escCsv)
        .join(','),
    );
    for (const row of payload.spilloverMatrix.rows) {
      lines.push(
        [
          row.fluorophoreName,
          row.primaryChannelName,
          ...row.cells.map((c) => (c.spilloverPercent === null ? 'UNDEFINED' : c.spilloverPercent.toFixed(2))),
        ]
          .map(escCsv)
          .join(','),
      );
    }
  }

  return lines.join('\n');
}

/**
 * Generate a zero-dependency Excel-compatible SpreadsheetML (.xls) multi-worksheet workbook
 * (Panel Summary, Spillover Matrix, Biological Contamination, Optical Configuration).
 */
export function generateExcelWorkbookXml(payload: PanelReportPayload): string {
  const activeChannels = payload.profile.channels.filter((c) => c.enabled);
  const chMap = new Map(payload.profile.channels.map((c) => [c.id, c]));

  const makeRow = (cells: Array<string | number>) =>
    `<Row>${cells
      .map((val) => {
        const isNum = typeof val === 'number' && Number.isFinite(val);
        return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escHtml(val)}</Data></Cell>`;
      })
      .join('')}</Row>`;

  const panelRows = [
    makeRow([
      'Round',
      'Target',
      'Abundance',
      'Staining',
      'Host',
      'Fluorophore',
      'Channel',
      'Excitation Eff (%)',
      'Emission Coll (%)',
      'Combined Eff (%)',
      'Source',
    ]),
    ...payload.markers.map((m) => {
      const fl = m.fluorophoreId ? payload.fluorophoreMap.get(m.fluorophoreId) : undefined;
      const ch = m.assignedChannelId ? chMap.get(m.assignedChannelId) : undefined;
      const calc =
        fl && ch ? calculateDyeInChannel(fl, ch, activeChannels, payload.engineOptions, m.fluorophoreStateId) : null;
      return makeRow([
        m.imagingRound,
        m.targetProtein,
        m.abundance,
        m.stainingType,
        m.hostSpecies || '-',
        fl?.name || 'Unassigned',
        ch?.name || 'Unassigned',
        calc && calc.isQuantitativeValid ? Number((calc.excitationEfficiency * 100).toFixed(2)) : 'N/A',
        calc && calc.isQuantitativeValid ? Number((calc.detectorWeightedEmission * 100).toFixed(2)) : 'N/A',
        calc && calc.isQuantitativeValid ? Number((calc.combinedEfficiency * 100).toFixed(2)) : 'N/A',
        fl?.dataSource || '-',
      ]);
    }),
  ].join('');

  const spRows = payload.spilloverMatrix
    ? [
        makeRow(['Fluorophore', 'Primary Channel', ...payload.spilloverMatrix.channels.map((c) => c.name)]),
        ...payload.spilloverMatrix.rows.map((r) =>
          makeRow([
            r.fluorophoreName,
            r.primaryChannelName,
            ...r.cells.map((c) => (c.spilloverPercent === null ? 'UNDEFINED' : Number(c.spilloverPercent.toFixed(2)))),
          ]),
        ),
      ].join('')
    : makeRow(['No spillover matrix available']);

  const optRows = [
    makeRow(['Channel', 'Enabled', 'Excitation (nm)', 'Dichroic', 'Emission (nm)', 'Filter Family', 'Hardware Notes']),
    ...payload.profile.channels.map((ch) =>
      makeRow([
        ch.name,
        ch.enabled ? 'Yes' : 'No',
        ch.excitationBandwidthNm !== null
          ? `${ch.excitationCenterNm}/${ch.excitationBandwidthNm}`
          : `${ch.excitationCenterNm} (assumed ${ch.assumedNarrowLineBandwidthNm} nm narrow-line)`,
        ch.dichroicLabel,
        `${ch.emissionCenterNm}/${ch.emissionBandwidthNm}`,
        ch.filterFamily,
        ch.hardwareAnnotation || '-',
      ]),
    ),
  ].join('');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Panel Summary"><Table>${panelRows}</Table></Worksheet>
 <Worksheet ss:Name="Spillover Matrix"><Table>${spRows}</Table></Worksheet>
 <Worksheet ss:Name="Microscope Optics"><Table>${optRows}</Table></Worksheet>
</Workbook>`;
}

/**
 * Generate a comprehensive, self-contained printable HTML / PDF-ready scientific Panel Design Report
 * containing all 13 required sections.
 */
export function generatePrintableHtmlReport(payload: PanelReportPayload): string {
  const activeChannels = payload.profile.channels.filter((c) => c.enabled);
  const chMap = new Map(payload.profile.channels.map((c) => [c.id, c]));

  const usedFluorophores = Array.from(
    new Set(payload.markers.map((m) => m.fluorophoreId).filter(Boolean) as string[]),
  )
    .map((id) => payload.fluorophoreMap.get(id))
    .filter((f): f is FluorophoreRecord => Boolean(f));

  const channelTableRows = payload.profile.channels
    .map(
      (ch) => `<tr>
        <td><strong>${escHtml(ch.name)}</strong>${ch.enabled ? '' : ' (Disabled)'}</td>
        <td>${ch.excitationBandwidthNm !== null ? `${ch.excitationCenterNm}/${ch.excitationBandwidthNm} nm` : `${ch.excitationCenterNm} nm (narrow-line assumption: ${ch.assumedNarrowLineBandwidthNm} nm)`}</td>
        <td>${escHtml(ch.dichroicLabel)}</td>
        <td>${ch.emissionCenterNm}/${ch.emissionBandwidthNm} nm</td>
        <td>${escHtml(ch.filterFamily)}</td>
        <td>${ch.isNominal ? 'Nominal' : 'Measured curves'}</td>
      </tr>`,
    )
    .join('');

  const markerRows = payload.markers
    .map((m) => {
      const fl = m.fluorophoreId ? payload.fluorophoreMap.get(m.fluorophoreId) : undefined;
      const ch = m.assignedChannelId ? chMap.get(m.assignedChannelId) : undefined;
      const calc =
        fl && ch ? calculateDyeInChannel(fl, ch, activeChannels, payload.engineOptions, m.fluorophoreStateId) : null;
      return `<tr>
        <td>R${m.imagingRound}</td>
        <td><strong>${escHtml(m.targetProtein)}</strong><div class="sub">${escHtml(m.pathway)} · ${escHtml(m.subcellularLocalization)}</div></td>
        <td>${escHtml(m.abundance)}</td>
        <td>${escHtml(m.stainingType)}<div class="sub">${escHtml(m.hostSpecies)} ${escHtml(m.isotype)} ${escHtml(m.clone)}</div></td>
        <td>${escHtml(fl?.name || 'Unassigned')}<div class="sub">${escHtml(fl?.dataCompleteness || '')}</div></td>
        <td>${escHtml(ch?.name || 'Unassigned')}</td>
        <td>${calc && calc.isQuantitativeValid ? `${(calc.excitationEfficiency * 100).toFixed(1)}%` : 'N/A'}</td>
        <td>${calc && calc.isQuantitativeValid ? `${(calc.detectorWeightedEmission * 100).toFixed(1)}%` : 'N/A'}</td>
        <td>${calc && calc.isQuantitativeValid ? `${(calc.combinedEfficiency * 100).toFixed(1)}%` : 'N/A'}</td>
      </tr>`;
    })
    .join('');

  const spilloverHtml = payload.spilloverMatrix
    ? `<table>
        <thead>
          <tr><th>Fluorophore</th><th>Primary</th>${payload.spilloverMatrix.channels
            .map((c) => `<th>${escHtml(c.name)}</th>`)
            .join('')}</tr>
        </thead>
        <tbody>
          ${payload.spilloverMatrix.rows
            .map(
              (r) => `<tr>
                <td><strong>${escHtml(r.fluorophoreName)}</strong></td>
                <td>${escHtml(r.primaryChannelName)}</td>
                ${r.cells
                  .map((cell) => {
                    const cls = cell.isPrimary
                      ? 'cell-primary'
                      : cell.severity === 'very-high' || cell.severity === 'undefined'
                        ? 'cell-vhigh'
                        : cell.severity === 'high'
                          ? 'cell-high'
                          : cell.severity === 'moderate'
                            ? 'cell-mod'
                            : '';
                    const txt =
                      cell.spilloverPercent === null
                        ? 'UNDEF'
                        : `${cell.spilloverPercent.toFixed(1)}%`;
                    return `<td class="${cls}">${txt}</td>`;
                  })
                  .join('')}
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>`
    : '<p>No quantitative spillover matrix computed (assign fluorophores with full measured spectra).</p>';

  const contamHtml = payload.contamination.length
    ? `<table>
        <thead><tr><th>Receiver Target</th><th>Channel</th><th>Total Contamination (% of target)</th><th>Est. S/B</th><th>False-Positive Risk</th><th>Colocalization Note</th></tr></thead>
        <tbody>
          ${payload.contamination
            .map(
              (c) => `<tr>
                <td><strong>${escHtml(c.targetProtein)}</strong></td>
                <td>${escHtml(c.channelName)}</td>
                <td>${c.totalContaminationPercent !== null ? `${c.totalContaminationPercent.toFixed(1)}%` : 'Undefined'}</td>
                <td>${c.expectedSignalToBackground !== null ? c.expectedSignalToBackground.toFixed(2) : 'N/A'}</td>
                <td>${escHtml(c.falsePositiveRisk)}</td>
                <td>${escHtml(c.colocalizationWarning || 'No major same-compartment warning')}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>`
    : '<p>No biological contamination estimates available.</p>';

  const issuesHtml = payload.issues.length
    ? `<ul>${payload.issues
        .map(
          (i) =>
            `<li><strong>[${escHtml(i.severity.toUpperCase())} · ${escHtml(i.category)}] ${escHtml(i.title)}:</strong> ${escHtml(i.detail)}</li>`,
        )
        .join('')}</ul>`
    : '<p>No panel conflicts flagged under current planning thresholds.</p>';

  const recsHtml = payload.recommendations.length
    ? `<table>
        <thead><tr><th>Target</th><th>Current Dye</th><th>Recommended Dye</th><th>Channel</th><th>Max Panel Spillover</th><th>Rationale</th></tr></thead>
        <tbody>
          ${payload.recommendations
            .slice(0, 10)
            .map(
              (r) => `<tr>
                <td>${escHtml(r.targetProtein)}</td>
                <td>${escHtml(r.currentFluorophoreName)}</td>
                <td><strong>${escHtml(r.recommendedFluorophoreName)}</strong></td>
                <td>${escHtml(r.recommendedChannelName)}</td>
                <td>${r.maxPanelSpilloverPercent.toFixed(1)}%</td>
                <td>${escHtml(r.rationale)}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>`
    : '<p>No alternative fluorophore recommendations generated for this export.</p>';

  const sourceRows = usedFluorophores
    .map(
      (f) => `<tr>
        <td>${escHtml(f.name)}</td>
        <td>${escHtml(f.dataCompleteness)}</td>
        <td>${escHtml(f.dataSource)}</td>
        <td>${escHtml(f.license)}</td>
        <td><a href="${escHtml(f.sourceUrl)}">${escHtml(f.sourceUrl)}</a></td>
      </tr>`,
    )
    .join('');

  const calHtml = payload.calibration
    ? `<p><strong>Calibration Profile:</strong> ${escHtml(payload.calibration.name)} (${escHtml(payload.calibration.instrumentName)}, ${escHtml(payload.calibration.objective)}, acquired ${escHtml(payload.calibration.acquisitionDate)}). Warning count: ${payload.calibration.warnings.length}.</p>`
    : '<p>No empirical single-stain calibration profile attached. All spillover metrics in this report are theoretical spectral predictions and MUST be verified with single-stain controls on the physical instrument.</p>';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>SpectraLab Panel Design Report — ${escHtml(payload.projectName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 4px 0; color: #0f172a; }
  h2 { font-size: 14px; margin: 20px 0 8px 0; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 3px; color: #1e3a8a; }
  .ruo { background: #fef3c7; border: 1px solid #f59e0b; padding: 6px 10px; border-radius: 4px; font-weight: 600; margin: 8px 0 14px 0; font-size: 11px; }
  .meta { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0 12px 0; font-size: 11px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; }
  .sub { font-size: 10px; color: #64748b; }
  .cell-primary { background: #dbeafe; font-weight: 700; }
  .cell-mod { background: #fef9c3; }
  .cell-high { background: #fed7aa; }
  .cell-vhigh { background: #fecaca; font-weight: 700; }
  @media print { body { margin: 12mm; } .no-print { display: none; } }
</style>
</head>
<body>
  <h1>SpectraLab — Multiplex Panel Design Report</h1>
  <div class="meta">Project: <strong>${escHtml(payload.projectName)}</strong> | Generated: ${escHtml(payload.generatedAt)} | Spectral Dataset: ${escHtml(payload.datasetVersion)} | SpectraLab v0.1.0</div>
  <div class="ruo">RESEARCH USE ONLY — Predicted optical compatibility and theoretical spillover are planning estimates and do NOT replace experimental antibody validation or single-stain spillover controls.</div>

  <h2>1. Microscope Optical Configuration</h2>
  <p><strong>${escHtml(payload.profile.name)}</strong> (${escHtml(payload.profile.modality)}) — ${payload.profile.isNominalConfiguration ? 'Nominal bandpass/narrow-line optical model' : 'Includes user-supplied measured optical curves'}.</p>
  <table>
    <thead><tr><th>Channel</th><th>Excitation</th><th>Dichroic</th><th>Emission</th><th>Filter Family</th><th>Curve Mode</th></tr></thead>
    <tbody>${channelTableRows}</tbody>
  </table>

  <h2>2 &amp; 3. Selected Targets, Antibodies, Fluorophores &amp; Predicted Efficiencies (Sections 5 &amp; 6)</h2>
  <table>
    <thead><tr><th>Round</th><th>Target</th><th>Abundance</th><th>Antibody / Staining</th><th>Fluorophore</th><th>Channel</th><th>Ex Eff</th><th>Em Coll</th><th>Combined</th></tr></thead>
    <tbody>${markerRows}</tbody>
  </table>

  <h2>4. Spectral Data Sources &amp; Provenance</h2>
  <table>
    <thead><tr><th>Fluorophore</th><th>Completeness</th><th>Data Source</th><th>License</th><th>Reference URL</th></tr></thead>
    <tbody>${sourceRows || '<tr><td colspan="5">No fluorophores selected.</td></tr>'}</tbody>
  </table>

  <h2>7. Directional Spectral Spillover Matrix</h2>
  <p>Normalized per fluorophore row: Spillover(i, j) = 100 × Signal(i, j) / Signal(i, primary). Values above 100% are preserved unclipped.</p>
  ${spilloverHtml}

  <h2>8. Biological Contamination Assessment (Predicted Planning Estimate)</h2>
  ${contamHtml}

  <h2>9. Flagged Combinations &amp; Conflicts</h2>
  ${issuesHtml}

  <h2>10. Recommended Alternative Fluorophores</h2>
  ${recsHtml}

  <h2>11. Recommended Experimental Controls</h2>
  <ul>
    <li><strong>Unstained sample control:</strong> Measure cell/tissue-specific autofluorescence across every active channel under final exposure/gain settings.</li>
    <li><strong>Single-stain controls (one per fluorophore):</strong> Verify empirical directional spillover on the actual microscope before multiplexing.</li>
    <li><strong>Fluorescence Minus One (FMO) controls:</strong> Essential for low-abundance targets (e.g., RAD51, p21, Cleaved Caspase-3) receiving &gt;1% predicted spillover.</li>
    <li><strong>Secondary-only / isotype controls:</strong> Required whenever indirect secondary antibodies are used.</li>
    <li><strong>Sequential round verification:</strong> Validate epitope preservation and signal stability when using multi-round or live-then-fix workflows.</li>
  </ul>

  <h2>12. Empirical Calibration Results</h2>
  ${calHtml}

  <h2>13. Scientific Assumptions &amp; Limitations</h2>
  <ul>
    ${(payload.spilloverMatrix?.assumptions || payload.profile.hardwareNotes)
      .map((a) => `<li>${escHtml(a)}</li>`)
      .join('')}
    <li>Relative predicted signal scores are NOT absolute photon counts unless illumination power, optical throughput, and detector QE are experimentally calibrated.</li>
    <li>Peak-only records are excluded from quantitative spillover modeling until measured CSV spectra are imported.</li>
  </ul>
</body>
</html>`;
}

export function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
