# Security & Privacy Policy — SpectraLab v0.1.0

## 1. Local-Only Data Processing Boundary

- **Zero mandatory backend / zero external AI account:** All spectral integration, spillover calculation, Web Worker optimization, empirical calibration, NNLS unmixing, and report generation run strictly inside the local web browser.
- **Zero telemetry by default:** No analytics scripts, beacons, or third-party tracking libraries are bundled.
- **No external transmission of panel data:** Confidential target lists, antibody inventories, attached instrument spec sheets, and empirical calibration plates are stored exclusively in browser `IndexedDB` (or exported locally by the user as JSON/CSV/HTML). External manufacturer links in Antibody Finder only open in a new tab when explicitly clicked by the user.

## 2. Supply Chain & Dependency Hygiene

- All runtime and development dependencies in `package.json` are version-pinned.
- `npm audit` is executed in CI (`ci.yml`) and passes with **0 known vulnerabilities** in v0.1.0.
- No API keys, OAuth credentials, or proprietary reagent inventories are stored in the repository.

## 3. Repository & Deployment Access Controls

- Do **not** publish confidential research panels, proprietary antibody inventories, or internal instrument specifications to public Git repositories.
- Do **not** assume a private GitHub source repository automatically enforces private GitHub Pages access; verify organization/enterprise access controls before enabling GitHub Pages.
