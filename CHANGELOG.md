# Changelog

## v0.1.0 — Multiplex Imaging Foundation (2026-12-02)

### Phase 1 — Spectral Foundation
- Preloaded `Custom HCI — 7 Channel / 8 Fluorophore Configuration` faithfully transcribed from the supplied optical specification sheet with preserved filter families and unresolved `CFP*` / `YFP*` annotations.
- Built Microscope Profile Builder with custom instrument shells, measured CSV optical/QE curve uploaders, spec sheet attachment, and JSON import/export.
- Bundled 156 verified full-spectrum fluorophores from FPbase (80 organic dyes, 36 fluorescent proteins including multi-state photoconvertible FPs, 40 functional probes) + 8 strictly separated peak-only reference entries.
- Built Fluorophore Compatibility Browser and local CSV/TXT spectrum importer.
- Built Interactive Plotly.js Spectra Viewer (dashed excitation, solid emission, shaded detection windows, 5 display modes, multi-state selector, SVG/PNG/PDF export).
- Implemented deterministic knot-merged spectral integration engine, sequential vs. simultaneous illumination modeling, and unclipped directional spillover matrix.

### Phase 2 — Panel Optimization
- Built Multiplex Antibody Panel Designer with 7 editable oncology assay templates, fluorophore/channel locking, and 11-rule conflict engine (correctly allowing same-host direct conjugates while flagging indirect cross-reactivity).
- Implemented Biological Contamination & Signal-to-Background model with abundance scenario analysis and same-compartment colocalization warnings.
- Implemented inline AI-assisted Alternative Fluorophore Recommender with physical rationales.
- Implemented Web-Worker constraint-based Automatic Panel Optimizer with 7 priority objectives, top-5 ranked candidates, score breakdown plots, and side-by-side comparison.

### Phase 3 & 4 Foundations Included in v0.1.0
- Implemented Empirical Spillover Calibration (Harmony TXT / IN Carta CSV / generic CSV parser, unstained subtraction, robust median-ratio regression, saturation & denominator warnings).
- Implemented Lawson-Hanson NNLS & Linear OLS Spectral Unmixing with Jacobi-SVD condition number and rank-deficiency diagnostics.
- Implemented Local Laboratory Antibody Inventory, privacy-safe Antibody Finder, IndexedDB project save/reopen, and 13-section printable HTML/PDF, CSV, Excel, and JSON Export Center.
- Verified with 22 Vitest scientific validation tests, Playwright E2E browser tests, ESLint, strict TypeScript, and zero-vulnerability `npm audit`.
