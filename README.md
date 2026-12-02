# SpectraLab — AI-Assisted Multiplex Antibody & Fluorophore Panel Designer

**Release:** `SpectraLab v0.1.0 — Multiplex Imaging Foundation`  
**Designation:** **Research Use Only (RUO)** — Theoretical optical compatibility and directional spectral spillover estimates do not replace experimental antibody titration or single-stain instrument controls.

SpectraLab is a standalone, 100% browser-native scientific application for designing, evaluating, optimizing, and calibrating multiplex fluorescence microscopy, immunofluorescence, high-content imaging (HCI), live-cell, organoid, and oncology phenotyping panels.

## Key Capabilities

- **Zero-Backend, Zero-External-AI Architecture:** All numerical spectral integration, directional spillover matrices, biological contamination models, combinatorial panel optimization (Web Worker), empirical calibration, NNLS spectral unmixing, and local project storage (`IndexedDB`) execute strictly in the browser.
- **Preloaded Microscope Profile:** Ships with `Custom HCI — 7 Channel / 8 Fluorophore Configuration` faithfully transcribed from the supplied optical specification sheet, preserving filter families, narrow-line bandwidth assumptions, and unresolved `CFP*`/`YFP*` hardware annotations without fabricating unmeasured curves.
- **Microscope Profile Builder:** Create, duplicate, edit, import/export custom optical profiles (blank shells for Operetta CLS, Opera Phenix, ImageXpress HCS.AI, CellInsight, Nikon CSU-W1, Zeiss LSM, Evident, Leica), import measured CSV/TXT transmission and detector QE curves, and attach instrument specification sheets locally.
- **Verified Measured Spectral Library:** Bundles **156 verified full-spectrum fluorophores** (80 organic/chemical dyes, 36 fluorescent proteins including multi-state photoconvertible FPs Dendra2, Kaede, and mEos3.2, and 40 functional probes) sourced from **FPbase** under its open data policy / CC BY-SA 4.0 attribution, cleanly separated from **8 peak-only reference records** (never converted to fabricated Gaussians).
- **Interactive Spectra Viewer (Plotly.js):** Dashed excitation curves, solid emission curves, shaded detection bands, excitation bands, narrow/laser lines, dichroic edges, detector QE overlays, 5 normalization/signal display modes, multi-state selection, and SVG/PNG/PDF export.
- **Deterministic Spectral & Spillover Engine:** Wavelength-aligned piecewise-exact quadrature (merging measured knots, zero extrapolation), sequential and simultaneous illumination groups, unclipped directional spillover (`>100%` preserved, zero primary flagged `UNDEFINED`), configurable planning thresholds, and biological contamination modeling.
- **Multiplex Panel Designer & Optimizer:** Interactive marker table, 7 editable oncology templates, fluorophore/channel locking, 11-rule conflict detector (never falsely flagging same-host direct conjugates), inline alternative fluorophore recommendations, and Web-Worker beam-search optimization across 7 priorities with top-5 score breakdowns and side-by-side comparison.
- **Empirical Calibration & NNLS Unmixing:** Harmony TXT / IN Carta CSV / generic CSV single-stain parser with unstained autofluorescence subtraction, robust Theil-Sen/median-ratio regression, saturation & denominator warnings, Lawson-Hanson NNLS unmixing, and Jacobi-SVD matrix condition number & rank diagnostics.
- **Export Center & Local Storage:** Save/reopen projects in `IndexedDB`, export/import reproducible JSON snapshots, and generate 13-section printable HTML/PDF Panel Design Reports, CSV tables, and multi-worksheet Excel (`.xls`) workbooks.

## Local Development & Verification

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

To rebuild the bundled FPbase spectral dataset reproducibly:

```bash
npm run fetch:spectra
```

## Static Offline / GitHub Pages Build

Vite is configured with relative base path (`./`, overridable via `VITE_BASE_PATH`), so `dist/` runs identically from GitHub Pages or any local static web server (`npm run preview`).

## Documentation

- [SCIENTIFIC_METHODS.md](SCIENTIFIC_METHODS.md) — Mathematical definitions, normalization conventions, and assumptions
- [VALIDATION.md](VALIDATION.md) — Automated scientific verification suite, reference checks, and limitations
- [DATA_SOURCES.md](DATA_SOURCES.md) — Spectral dataset provenance, SHA-256 manifest, and licensing review
- [SECURITY.md](SECURITY.md) — Privacy boundary, zero-telemetry architecture, and dependency audit posture
- [CHANGELOG.md](CHANGELOG.md) — Version history
- [ROADMAP.md](ROADMAP.md) — Subsequent development milestones
