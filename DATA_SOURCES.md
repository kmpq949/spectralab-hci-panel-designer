# Spectral Data Sources & Licensing Review — SpectraLab v0.1.0

## 1. Authorized Bundled Full-Spectrum Dataset (`data/fluorophores/verified-spectra.json`)

- **Primary Source:** **FPbase** — The Fluorescent Protein Database ([https://www.fpbase.org/](https://www.fpbase.org/))
- **API Endpoint:** `https://www.fpbase.org/graphql/` (reproducible build script: `scripts/fetch-fpbase-spectra.mjs`)
- **Citation:** Lambert, TJ (2019). *FPbase: a community-editable fluorescent protein database.* Nature Methods 16, 277–278. doi:10.1038/s41592-019-0352-8.
- **License & Redistribution Terms:** Per FPbase Terms of Use ([https://www.fpbase.org/terms/](https://www.fpbase.org/terms/)):
  > *"The data contained in the FPbase are free of all copyright restrictions and made fully and freely available for both non-commercial and commercial use. Users of the data should attribute the original authors of the corresponding data (referenced on the corresponding protein page)."*  
  Site content is additionally marked under **CC BY-SA 4.0**. Each bundled record retains its exact `sourceUrl`, `sourceDetail`, `measurementConditions`, `datasetVersion`, and `license` fields.
- **Dataset Counts (`2026.12-fpbase-v1`):**
  - **156 fluorophores** with verified full measured excitation/absorption AND emission spectra (`dataCompleteness: "measured-full"`):
    - 80 organic / chemical dyes (Alexa Fluor, Alexa Fluor Plus, CF, ATTO, DyLight, Cy, Janelia Fluor, Abberior STAR, IRDye, FITC, Oregon Green, Rhodamine/TRITC, Texas Red, BODIPY, Pacific Blue/Orange)
    - 36 fluorescent proteins (including 3 multi-state photoconvertible FPs: `Dendra2`, `Kaede`, `mEos3.2`)
    - 40 functional fluorescent probes (DAPI, Hoechst 33342/33258, Acridine Orange, Propidium Iodide, Calcein AM, SYTOX, LysoTracker, MitoTracker, TMRE, JC-1, BODIPY 493/503, BODIPY 581/591, CellMask, CellROX, MitoSOX, pHrodo, DRAQ5)

## 2. Peak-Only Reference Records (`data/fluorophores/peak-only-records.json`)

- **8 peak-only records** (e.g., CellBrite Green, MemBrite Fix 640/660, CellEvent Caspase-3/7 Green, Image-iT Green Hypoxia, CellTrace Violet, SPiDER-βGal, Fluo-4 AM, BODIPY FL C12) are included strictly as metadata/peak-maxima reference pointers where full vendor spectra are NOT redistributed without authorization.
- These entries are **never** converted into synthetic Gaussian curves and are **excluded** from validated quantitative compatibility/spillover assessments until the user imports a measured spectrum CSV locally.

## 3. Proprietary Vendor Spectral Viewers (User-Controlled CSV Import Only)

SpectraLab does **not** scrape or redistribute restricted proprietary datasets from Thermo Fisher Fluorescence SpectraViewer, Biotium Spectra Viewer, or ATTO-TEC datasheets. Users who obtain authorized CSV/TXT exports from these portals can import them locally via the **Fluorophore Library → Import Real Spectrum CSV** workflow; imported data remains strictly in local browser `IndexedDB`.
