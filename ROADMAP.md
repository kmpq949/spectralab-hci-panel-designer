# Roadmap — SpectraLab

## Completed in v0.1.0 — Multiplex Imaging Foundation
- Phase 1: Spectral Foundation (Microscope Builder, 156 verified FPbase spectra, CSV importer, Plotly Spectra Viewer, deterministic spectral integration, directional spillover matrix).
- Phase 2: Panel Optimization (Multiplex Panel Designer, Biological Contamination model, Alternative Dye Recommender, Web-Worker Beam-Search Optimizer, Original-vs-Optimized comparison).
- Phase 3 & 4 Core: Empirical single-stain calibration (Harmony TXT / IN Carta CSV), NNLS unmixing with matrix conditioning diagnostics, Local Antibody Inventory, 7 Oncology templates, IndexedDB project persistence, and 13-section report exports.

## Planned Next Releases
- **v0.2.0 — Expanded Spectral & Measured Filter Library:** Add additional open-licensed dye families (more CF, ATTO, Janelia Fluor, and Abberior STAR variants via FPbase sync), multi-state ratiometric probe presets (JC-1 monomer/aggregate, BODIPY C11 reduced/oxidized, Fura-2), and Chroma/Semrock user-import presets.
- **v0.3.0 — Advanced Calibration & Unmixing Validation:** Add predicted-vs-measured interactive Bland-Altman & scatter calibration diagnostics, multi-plate QC tracking, and single-cell FCS/Harmony object-level batch unmixing export.
- **v0.4.0 — Optional Enterprise AI Interpretation Layer:** Add strictly opt-in, user-configured enterprise LLM endpoint support for natural-language assay troubleshooting while preserving 100% offline local functionality by default.
