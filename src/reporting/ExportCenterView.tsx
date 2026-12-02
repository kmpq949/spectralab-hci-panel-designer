import React, { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  generateExcelWorkbookXml,
  generatePanelCsv,
  generatePrintableHtmlReport,
  triggerFileDownload,
  type PanelReportPayload,
} from '@/reporting';
import {
  parseProjectSnapshot,
  serializeProjectSnapshot,
  type FullWorkspaceSnapshot,
} from '@/storage/indexedDb';
import type { SpectraLabProject } from '@/types';

interface ExportCenterViewProps {
  projectName: string;
  onChangeProjectName: (name: string) => void;
  savedProjects: SpectraLabProject[];
  onSaveProjectToIdb: (name: string) => Promise<void>;
  onLoadProjectFromIdb: (project: SpectraLabProject) => void;
  onDeleteProjectFromIdb: (id: string) => Promise<void>;
  buildReportPayload: () => PanelReportPayload;
  buildWorkspaceSnapshot: () => FullWorkspaceSnapshot;
  onImportWorkspaceSnapshot: (snapshot: FullWorkspaceSnapshot) => Promise<void>;
}

export const ExportCenterView: React.FC<ExportCenterViewProps> = ({
  projectName,
  onChangeProjectName,
  savedProjects,
  onSaveProjectToIdb,
  onLoadProjectFromIdb,
  onDeleteProjectFromIdb,
  buildReportPayload,
  buildWorkspaceSnapshot,
  onImportWorkspaceSnapshot,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  const slug = (projectName || 'spectralab-panel').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const handleDownloadHtmlReport = () => {
    const html = generatePrintableHtmlReport(buildReportPayload());
    triggerFileDownload(html, `${slug}-panel-report.html`, 'text/html;charset=utf-8');
    setFeedback('Exported comprehensive 13-section Panel Design Report (HTML).');
  };

  const handleOpenPrintablePdf = () => {
    const html = generatePrintableHtmlReport(buildReportPayload());
    const win = window.open('', '_blank', 'width=1060,height=800');
    if (!win) {
      handleDownloadHtmlReport();
      return;
    }
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 300);
  };

  const handleDownloadCsv = () => {
    const csv = generatePanelCsv(buildReportPayload());
    triggerFileDownload(csv, `${slug}-panel-spillover.csv`, 'text/csv;charset=utf-8');
    setFeedback('Exported CSV panel summary & directional spillover matrix.');
  };

  const handleDownloadExcel = () => {
    const xml = generateExcelWorkbookXml(buildReportPayload());
    triggerFileDownload(xml, `${slug}-workbook.xls`, 'application/vnd.ms-excel');
    setFeedback('Exported multi-worksheet Excel workbook (.xls SpreadsheetML).');
  };

  const handleDownloadJsonSnapshot = () => {
    const json = serializeProjectSnapshot(buildWorkspaceSnapshot());
    triggerFileDownload(json, `${slug}-workspace.json`, 'application/json');
    setFeedback('Exported reproducible workspace JSON snapshot.');
  };

  const handleImportJson = async (file: File) => {
    try {
      const snap = parseProjectSnapshot(await file.text());
      await onImportWorkspaceSnapshot(snap);
      setFeedback(`Loaded workspace snapshot "${snap.project.name}" from ${file.name}.`);
    } catch (err) {
      setFeedback(`Snapshot import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Export Center &amp; Local Project Storage
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Save and reopen projects locally in IndexedDB, export reproducible JSON snapshots, and generate comprehensive 13-section Panel Design Reports.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/40 px-3 py-2 text-xs text-brand-800 dark:text-brand-200">
          {feedback}
        </div>
      )}

      {/* Save & Reopen Local Projects (IndexedDB) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Active Project Name
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => onChangeProjectName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-medium"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await onSaveProjectToIdb(projectName);
              setFeedback(`Saved "${projectName}" locally to IndexedDB.`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-xs font-semibold"
          >
            <Save className="w-4 h-4" /> Save Project to IndexedDB
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700">
            <Upload className="w-4 h-4" /> Import JSON Snapshot
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportJson(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Saved Browser Projects ({savedProjects.length})
          </h3>
          {savedProjects.length === 0 ? (
            <p className="text-xs text-slate-500">
              No saved projects yet. Click "Save Project to IndexedDB" above to store the current panel, optical settings, and viewer selection locally.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {savedProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{proj.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {proj.markers.length} marker(s) · Saved {new Date(proj.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadProjectFromIdb(proj);
                        setFeedback(`Reopened saved project "${proj.name}".`);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <FolderOpen className="w-3.5 h-3.5" /> Reopen
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProjectFromIdb(proj.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                      title="Delete saved project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scientific Report & Data Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
          <div>
            <FileText className="w-5 h-5 text-brand-600 mb-2" />
            <div className="font-bold text-sm">13-Section Panel Report (HTML)</div>
            <p className="text-slate-500 mt-1">
              Self-contained report with microscope specs, targets, data provenance, spillover matrix, biological contamination, recommendations, controls, and assumptions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3 py-2 font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Download HTML Report
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
          <div>
            <Printer className="w-5 h-5 text-indigo-600 mb-2" />
            <div className="font-bold text-sm">Printable PDF Report</div>
            <p className="text-slate-500 mt-1">
              Opens print-formatted scientific panel report ready to Save as PDF from your browser without server uploads.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenPrintablePdf}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
          <div>
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 mb-2" />
            <div className="font-bold text-sm">CSV &amp; Multi-Sheet Excel</div>
            <p className="text-slate-500 mt-1">
              Export panel metrics, optical efficiencies, directional spillover matrix, and instrument config for downstream spreadsheets.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-2 font-semibold"
            >
              Excel (.xls)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
          <div>
            <Download className="w-5 h-5 text-amber-600 mb-2" />
            <div className="font-bold text-sm">Reproducible JSON Snapshot</div>
            <p className="text-slate-500 mt-1">
              Bundles active project, microscope profile, imported spectra, antibody inventory, and empirical calibrations for team sharing.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJsonSnapshot}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-2 font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON Snapshot
          </button>
        </div>
      </div>
    </div>
  );
};
