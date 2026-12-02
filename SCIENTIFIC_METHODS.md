# Scientific Methods — SpectraLab v0.1.0

> **Research Use Only:** All optical compatibility, directional spillover, and biological contamination calculations represent deterministic planning predictions under explicitly stated assumptions. They do not replace empirical antibody validation or single-stain microscope controls.

## 1. Spectral Representation and Non-Extrapolation

- Every measured spectrum $S(\lambda)$ is stored as ordered $(\lambda_k, y_k)$ pairs in nanometers (`nm`).
- Evaluation uses strict piecewise-linear interpolation within $[\lambda_{\min}, \lambda_{\max}]$. Outside measured support, $S(\lambda) = 0$ (no Gaussian tail extrapolation). Any overlap between an active optical band and unmeasured spectral regions emits an explicit range warning.
- Peak-only records (`dataCompleteness: "peak-only"`) have empty spectral arrays and are **strictly excluded** from validated quantitative compatibility and spillover calculations. SpectraLab never synthesizes Gaussian curves from peak maxima and presents them as measured data.

## 2. Wavelength-Aligned Numerical Integration

For any integration interval $[a, b]$, SpectraLab builds a wavelength-aligned quadrature grid combining uniform sampling (`stepNm`, refined for narrow bands) **merged with all measured knots** from the fluorophore spectrum and any user-supplied optical curves within $[a, b]$. Composite trapezoidal quadrature is therefore piecewise-exact for linearly interpolated spectra regardless of non-uniform vendor sampling intervals.

## 3. Excitation Coupling $X(i, j)$

Let $E_{\text{ex}, i}^{\text{norm}}(\lambda) = E_{\text{ex}, i}(\lambda) / \max_\lambda E_{\text{ex}, i}(\lambda)$ be the peak-normalized excitation (or absorption) spectrum of fluorophore $i$. For optical channel $j$ with excitation-path transmission $T_{\text{ex}, j}(\lambda) = T_{\text{ex-filter}, j}(\lambda) \cdot T_{\text{dich-ex}, j}(\lambda)$:

$$
X(i, j) = \frac{\int E_{\text{ex}, i}^{\text{norm}}(\lambda) \, T_{\text{ex}, j}(\lambda) \, d\lambda}{\int T_{\text{ex}, j}(\lambda) \, d\lambda} \in [0, 1]
$$

- When a measured excitation filter CSV is absent and bandwidth is supplied (e.g. `486/14`), $T_{\text{ex-filter}, j}$ uses a nominal top-hat bandpass $[\lambda_c - \Delta\lambda/2, \lambda_c + \Delta\lambda/2]$ (labeled as nominal).
- When excitation bandwidth is absent in the instrument datasheet (e.g. `509` and `578` on the default Custom HCI profile), a configurable nominal narrow-line top-hat (default `4 nm`) is used and explicitly labeled in the assumption log.
- **Sequential vs. Simultaneous Illumination:** In sequential mode, effective power-weighted excitation is $X_{\text{eff}}(i, j) = P_j X(i, j)$. When simultaneous illumination groups are enabled and channel $j$ belongs to group $G$, $X_{\text{eff}}(i, j) = \sum_{k \in G} P_k X(i, k)$ over all enabled channels $k \in G$.

## 4. Emission Collection Efficiency $E(i, j)$

For fluorophore $i$ with measured emission spectrum $F_i(\lambda)$ and channel $j$ detection-path transmission $T_{\text{em}, j}(\lambda) = T_{\text{em-filter}, j}(\lambda) \cdot T_{\text{dich-em}, j}(\lambda)$ and detector quantum efficiency $\text{QE}_j(\lambda)$:

$$
E(i, j) = \frac{\int F_i(\lambda) \, T_{\text{em}, j}(\lambda) \, \text{QE}_j(\lambda) \, d\lambda}{\int F_i(\lambda) \, d\lambda} \in [0, 1]
$$

When $\text{QE}_j(\lambda)$ or dichroic curves are not supplied, they default to `1.0` and are recorded explicitly in the calculation assumptions.

## 5. Molecular Brightness & Relative Predicted Signal

When verified extinction coefficient $\varepsilon_i$ ($\text{M}^{-1}\text{cm}^{-1}$) and quantum yield $\Phi_i$ are available:

$$
B_i = \frac{\varepsilon_i \cdot \Phi_i}{1000}
$$

Because $E_{\text{ex}, i}^{\text{norm}}(\lambda)$ is strictly peak-normalized to `1.0`, $\varepsilon_i$ is never double-counted. Relative predicted detector signal is:

$$
S(i, j) = X_{\text{eff}}(i, j) \cdot E(i, j) \cdot B_i^{\star} \cdot \left(\frac{t_{\text{exp}, j}}{100\text{ ms}}\right) \cdot g_j
$$

where $B_i^{\star} = B_i$ if verified brightness is available (else `1.0`, explicitly flagged). Because absolute illumination power and optical throughput are uncalibrated in nominal profiles, $S(i, j)$ is reported strictly as a **relative prediction**, never absolute photon counts.

## 6. Directional Spectral Spillover Matrix

For fluorophore $i$ assigned to primary channel $p(i)$:

$$
\text{Spillover}(i, j) = 100 \times \frac{S(i, j)}{S(i, p(i))}
$$

- Values above `100%` are preserved unclipped when an unintended channel detects dye $i$ more efficiently than $p(i)$.
- When $S(i, p(i)) \le \tau_{\text{det}}$ (default $10^{-6}$), spillover is flagged `UNDEFINED`.
- Default planning severity categories (`<1%` low, `1–5%` review, `5–10%` moderate, `10–20%` high, `>20%` very high) are user-configurable planning thresholds, not universal scientific standards.

## 7. Biological Contamination Model

For donor marker $d$ and receiver marker $r$ acquired in the same imaging round, donor spillover into channel $p(r)$ scales by either the user-specified primary intensity or relative target abundance planning multipliers (`very-low=0.2`, `low=0.5`, `medium=1.0`, `high=2.5`, `very-high=5.0`) × staining efficiency × DOL factor. Total contamination relative to intended signal and estimated signal-to-background $S_r / (A_r + \sum_{d \ne r} C_{d \to r})$ are explicitly labeled as predicted estimates.

## 8. Constraint-Based Panel Optimization

Optimization runs asynchronously in a Web Worker using constraint-respecting beam search over pre-filtered verified fluorophore-channel candidates while strictly preserving locked fluorophores/channels, disabled channels, mutually exclusive configurations, and assay mode compatibility. Because candidates are pre-filtered per channel and pruned by beam width, results explicitly report `isProvenGlobalOptimum: false`.

## 9. Empirical Calibration & NNLS Spectral Unmixing

Single-stain control intensities are background-subtracted using the per-channel median of unstained controls, then regressed via robust zero-intercept median-ratio (Theil-Sen) slopes. Linear unmixing solves $\min_{x \ge 0} \| M x - y \|_2^2$ via the Lawson-Hanson active-set NNLS algorithm after evaluating singular values $\sigma_k = \sqrt{\lambda_k(M^T M)}$ via cyclic Jacobi eigendecomposition to flag rank-deficient or poorly conditioned ($\kappa(M) \ge 50$) mixing matrices.
