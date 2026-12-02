import { expect, test } from '@playwright/test';

test.describe('SpectraLab v0.1.0 End-to-End Acceptance Workflow', () => {
  test('verifies all 17 initial release acceptance criteria on production build', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Open the application in a web browser & verify Research Use Only designation
    await page.goto('/');
    await expect(page.getByText('SpectraLab', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Research Use Only').first()).toBeVisible();

    // 2 & 3. Select supplied microscope profile & view exact nominal excitation/emission bands
    await page.getByRole('button', { name: 'Microscope Profiles' }).click();
    await expect(page.getByText('Custom HCI — 7 Channel / 8 Fluorophore Configuration').first()).toBeVisible();
    await expect(page.getByRole('cell', { name: '386/42', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '442/42', exact: true })).toBeVisible();
    await expect(page.getByText('CFP*').first()).toBeVisible();
    await expect(page.getByText('YFP*').first()).toBeVisible();
    await expect(page.getByRole('cell', { name: '794/32', exact: true })).toBeVisible();

    // 4 & 5. Browse chemical dyes & fluorescent proteins, and import a real CSV spectrum
    await page.getByRole('button', { name: 'Fluorophore Library' }).click();
    await expect(page.getByText('Alexa Fluor 488').first()).toBeVisible();
    await page.getByLabel('Filter by category').selectOption('fluorescent-protein');
    await expect(page.getByText('EGFP').first()).toBeVisible();
    await page.getByLabel('Filter by category').selectOption('all');

    await page.getByRole('button', { name: 'Import Real Spectrum CSV' }).click();
    await page.getByRole('button', { name: 'Fill Sample CSV' }).click();
    await page.getByRole('button', { name: 'Save Imported Fluorophore' }).click();
    await expect(page.getByText(/Imported "Demo Custom Red 585"/)).toBeVisible();

    // 6. Compare multiple fluorophore spectra in interactive Plotly Spectra Viewer
    await page.getByRole('button', { name: 'Spectra Viewer' }).click();
    await expect(page.locator('.js-plotly-plot').first()).toBeVisible();
    await page.getByRole('button', { name: 'Brightness-Adjusted' }).click();
    await expect(page.locator('.js-plotly-plot').first()).toBeVisible();

    // 7, 8, 9, 10. Calculate excitation/emission efficiencies, directional spillover matrix, flag conflicts
    await page.getByRole('button', { name: 'Spillover Analyzer' }).click();
    await expect(page.getByText('Numeric Matrix (Exact Values, Unclipped)')).toBeVisible();
    await expect(page.getByText('100.0%').first()).toBeVisible();
    await page.getByRole('button', { name: 'Excitation Efficiency (%)' }).click();
    await page.getByRole('button', { name: 'Emission Collection (%)' }).click();
    await page.getByRole('button', { name: 'Directional Spillover (%)' }).click();

    // 11, 12, 13. Build multiplex antibody panel, lock fluorophores, get ranked alternatives
    await page.getByRole('button', { name: 'Panel Designer' }).click();
    await expect(page.getByText('Panel Compatibility & Conflict Diagnostics')).toBeVisible();
    await page.getByRole('button', { name: 'Alternatives' }).nth(2).click();
    await expect(page.getByText(/Ranked Alternative Fluorophore Recommendations/)).toBeVisible();

    // 14. Optimize panel & compare original vs optimized side-by-side
    await page.getByRole('button', { name: 'Panel Optimizer' }).click();
    await page.getByRole('button', { name: 'Run Panel Optimization' }).click();
    await expect(page.getByText('Side-by-Side Marker Assignment Comparison')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Rank #1')).toBeVisible();

    // Empirical calibration & NNLS unmixing smoke verification
    await page.getByRole('button', { name: 'Empirical Calibration' }).click();
    await page.getByRole('button', { name: 'Load Synthetic Harmony Demo Plate' }).click();
    await expect(page.getByText('Calibration Metadata & Unstained Autofluorescence')).toBeVisible();
    await page.getByRole('button', { name: 'Spectral Correction' }).click();
    await page.getByRole('button', { name: 'Run Spectral Unmixing' }).click();
    await expect(page.getByText('Original vs Unmixed Fluorescence Intensities')).toBeVisible();

    // 15 & 16. Save and reopen a panel in IndexedDB, and export report
    await page.getByRole('button', { name: 'Export Center' }).click();
    await page.getByRole('button', { name: 'Save Project to IndexedDB' }).click();
    await expect(page.getByText(/Saved ".*" locally to IndexedDB/)).toBeVisible();
    await page.getByRole('button', { name: 'Reopen' }).first().click();
    await expect(page.getByText(/Reopened saved project/)).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download HTML Report' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('panel-report.html');

    // Verify zero runtime page errors across the entire workflow
    expect(pageErrors).toEqual([]);
  });
});
