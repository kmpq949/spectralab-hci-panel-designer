# SpectraLab Architecture Overview

SpectraLab v0.1.0 is a static, browser-native React + TypeScript + Vite application organized into strictly separated scientific computation modules and interactive UI views.

## Module Boundaries

- `src/spectral-engine/` — Pure deterministic numerical integration, strict non-extrapolating interpolation, knot-merged quadrature, sequential & simultaneous excitation coupling, compatibility scoring, and CSV spectrum parsing.
- `src/spillover/` — Directional spillover matrix (`100 × S(i,j) / S(i,primary)`), biological contamination model, and 11-category panel conflict rule engine.
- `src/panel-optimizer/` — Alternative fluorophore recommendation engine and constraint-based combinatorial beam-search optimizer across 7 priority objectives.
- `src/workers/optimizer.worker.ts` — Dedicated ES module Web Worker executing combinatorial panel optimization off the UI thread.
- `src/calibration/` — Harmony TXT, IN Carta CSV, and generic CSV parser with median unstained baseline subtraction and robust zero-intercept Theil-Sen/median-ratio spillover estimation.
- `src/unmixing/` — Cyclic Jacobi eigendecomposition of Gram matrix $M^T M$ for condition number $\kappa(M)$ and rank diagnostics, paired with Lawson-Hanson NNLS and linear OLS unmixing.
- `src/storage/indexedDb.ts` — Local browser `IndexedDB` persistence (projects, custom microscope profiles, imported spectra, antibody inventory, calibrations) with automatic `localStorage` fallback and JSON workspace snapshots.
- `src/reporting/` — Self-contained 13-section printable HTML/PDF Panel Design Report, CSV summary/spillover export, and zero-dependency Excel SpreadsheetML multi-sheet workbook export.

## Data Assets

- `data/fluorophores/verified-spectra.json` — 156 FPbase full measured spectra (copyright-free / CC BY-SA 4.0).
- `data/fluorophores/peak-only-records.json` — 8 peak-only metadata references excluded from quantitative calculations.
- `data/microscope-profiles/default-custom-hci.json` — Faithfully transcribed Custom HCI 7-channel / 8-fluorophore optical profile.
- `data/panel-templates/oncology-templates.json` — 7 editable oncology assay templates with explicit workflow caveats.
