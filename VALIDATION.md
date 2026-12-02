# Validation Report — SpectraLab v0.1.0

> **Honest Validation Scope:** Automated unit and browser tests validate numerical fidelity, software invariants, and UI workflows. They do **NOT** constitute experimental wet-lab validation of any antibody panel or microscope configuration. Maintain the **Research Use Only** designation.

## 1. Automated Scientific Calculation Tests (`tests/unit/spectral-validation.test.ts`)

All 22 deterministic Vitest test cases verify the exact requirements in Section 21:

| # | Test Scenario | Reference / Assertion | Status |
|---|---|---|---|
| 00a | Bundled FPbase dataset integrity | 156 full measured spectra (>=15 pts each) strictly separated from 8 peak-only records | Verified |
| 00b | Default Custom HCI optical config | Exact transcription of all 8 channels, filter families, `CFP*`/`YFP*` annotations, null bandwidths | Verified |
| 01 | Analytical reference integral | Exact trapezoid area of triangle (base 40, height 1 → area 20.0) and exact 0.75 central collection fraction | Verified |
| 02 | Perfect spectral separation | 0% directional spillover and 0.0 pairwise overlap | Verified |
| 03 | Identical fluorophore spectra | 1.0 pairwise overlap and 100% cross-channel spillover | Verified |
| 04 | Partial excitation overlap | Exact 0.50 efficiency with knot-merged quadrature | Verified |
| 05 | Partial emission overlap | Exact 0.50 fractional emission collection | Verified |
| 06 | High emission overlap + zero cross-excitation | ~0% spillover in sequential mode despite >50% emission overlap | Verified |
| 07 | Asymmetric directional spillover | Real FPbase AF488 ↔ AF568 directional asymmetry on Custom HCI profile | Verified |
| 08 | Zero primary-channel detection | Flagged `UNDEFINED` (`spilloverPercent: null`), never `NaN`/`Infinity` | Verified |
| 09 | Spillover > 100% | Preserved unclipped with `exceeds100Percent: true` | Verified |
| 10 | Unequal fluorophore brightness | Bright donor into dim receiver produces >10× higher % biological contamination | Verified |
| 11 | Unequal exposure times | 5× exposure ratio scales directional spillover by exact 5.0× | Verified |
| 12 | Unknown excitation bandwidths | YFP* (509 nm) labeled with narrow-line approximation assumption | Verified |
| 13 | Peak-only / missing spectra | Excluded from validated quantitative scoring (`insufficient-spectral-info`) | Verified |
| 14 | Missing vs. measured detector QE | Missing QE explicitly flagged; 0.5 flat QE halves weighted emission collection | Verified |
| 15 | Simultaneous vs. sequential excitation | Simultaneous group introduces strong cross-excitation vs 0% sequential | Verified |
| 16 | Multi-state fluorophores | Photoconvertible Dendra2 Green vs. Red states switch optimal channel from FITC to TRITC | Verified |
| 17 | Conflict rules & same-host direct conjugates | Direct conjugates sharing Rabbit host produce 0 indirect warnings; indirect same-host triggers error | Verified |
| 18 | Locked channel/fluorophore optimization | Optimizer preserves locked Hoechst/DAPI assignment; recommender never suggests disabled channels | Verified |
| 19 | Rank-deficient & synthetic calibration/NNLS | Singular matrix flagged `rank=1 < 2`; synthetic Harmony plate recovers 15%/8% spillover and exact NNLS abundances (500, 800) | Verified |
| 20 | CSV percentage spectrum parsing | 3-column CSV auto-scaled to `[0, 1]` with explicit normalization log | Verified |

## 2. End-to-End Browser Verification (`tests/e2e/spectralab-workflow.spec.ts`)

Playwright headless Chromium tests execute against the static production Vite bundle (`dist/` via `vite preview`) verifying all 17 initial release acceptance criteria, including real CSV spectrum import, interactive Plotly rendering, spillover matrix computation, locking, optimization, side-by-side comparison, project save/reopen in IndexedDB, and report export.

## 3. Known Scientific Limitations (v0.1.0)

1. **Nominal optical transfer functions:** Default Custom HCI channels use nominal top-hat bandpasses and a configurable narrow-line approximation for unspecified excitation bandwidths (`509 nm`, `578 nm`) until user-measured filter, dichroic, and camera QE CSVs are uploaded.
2. **Unresolved hardware annotations:** The specification sheet's `CFP*` and `YFP*` asterisks and 7-channel vs. 8-fluorophore independence remain flagged for user confirmation on the physical instrument.
3. **No fabricated commercial antibody catalogs:** Live vendor catalog APIs are not queried (to avoid leaking confidential panel designs and avoid scraping); product availability must be verified through manufacturer portals or local lab inventory.
4. **Heuristic beam-search optimizer:** Panel optimization operates on pre-filtered top candidates per channel and does not claim a mathematically proven global optimum across the entire dye database.
