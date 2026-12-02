import type { UnmixingResult } from '@/types';

/**
 * Compute eigenvalues of a real symmetric n x n matrix via cyclic Jacobi rotations.
 * Used to determine exact singular values sqrt(lambda_i(M^T M)), numerical rank,
 * and 2-norm condition number kappa(M) = sigma_max / sigma_min.
 */
export function symmetricEigenvaluesJacobi(A: number[][], maxSweeps = 60): number[] {
  const n = A.length;
  if (n === 0) return [];
  const M = A.map((row) => [...row]);

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOffDiag = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        maxOffDiag = Math.max(maxOffDiag, Math.abs(M[p][q]));
      }
    }
    if (maxOffDiag < 1e-12) break;

    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = M[p][q];
        if (Math.abs(apq) < 1e-14) continue;
        const app = M[p][p];
        const aqq = M[q][q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        M[p][p] = app - t * apq;
        M[q][q] = aqq + t * apq;
        M[p][q] = 0;
        M[q][p] = 0;

        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = M[r][p];
          const arq = M[r][q];
          M[r][p] = c * arp - s * arq;
          M[p][r] = M[r][p];
          M[r][q] = s * arp + c * arq;
          M[q][r] = M[r][q];
        }
      }
    }
  }

  return M.map((row, i) => row[i]).sort((a, b) => b - a);
}

/**
 * Analyze matrix conditioning and rank of a mixing matrix M (rows = channels, cols = fluorophores).
 */
export function analyzeMixingMatrixConditioning(M: number[][]): {
  numChannels: number;
  numFluorophores: number;
  singularValues: number[];
  rank: number;
  conditionNumber: number;
  isRankDeficient: boolean;
  isWellConditioned: boolean;
  warnings: string[];
} {
  const numChannels = M.length;
  const numFluorophores = numChannels > 0 ? M[0].length : 0;
  const warnings: string[] = [];

  if (numChannels === 0 || numFluorophores === 0) {
    return {
      numChannels,
      numFluorophores,
      singularValues: [],
      rank: 0,
      conditionNumber: Infinity,
      isRankDeficient: true,
      isWellConditioned: false,
      warnings: ['Mixing matrix is empty.'],
    };
  }

  if (numChannels < numFluorophores) {
    warnings.push(
      `Underdetermined system: ${numChannels} detection channel(s) cannot uniquely separate ${numFluorophores} fluorophore(s).`,
    );
  }

  // Compute Gram matrix G = M^T M (numFluorophores x numFluorophores)
  const G: number[][] = Array.from({ length: numFluorophores }, () =>
    Array(numFluorophores).fill(0),
  );
  for (let i = 0; i < numFluorophores; i++) {
    for (let j = i; j < numFluorophores; j++) {
      let sum = 0;
      for (let r = 0; r < numChannels; r++) {
        sum += M[r][i] * M[r][j];
      }
      G[i][j] = sum;
      G[j][i] = sum;
    }
  }

  const eigvals = symmetricEigenvaluesJacobi(G);
  const singularValues = eigvals.map((ev) => (ev > 1e-14 ? Math.sqrt(ev) : 0));
  const sigmaMax = singularValues[0] || 0;
  const sigmaMin = singularValues[singularValues.length - 1] || 0;
  const tol = Math.max(numChannels, numFluorophores) * 1e-6 * Math.max(1, sigmaMax);
  const rank = singularValues.filter((s) => s > tol).length;

  const conditionNumber =
    sigmaMin > tol ? sigmaMax / sigmaMin : Infinity;
  const isRankDeficient = rank < numFluorophores || numChannels < numFluorophores;
  const isWellConditioned = !isRankDeficient && conditionNumber < 30;

  if (isRankDeficient) {
    warnings.push(
      `Rank-deficient mixing matrix (rank ${rank} < ${numFluorophores} fluorophores): two or more fluorophores are spectrally indistinguishable under this optical configuration.`,
    );
  } else if (conditionNumber >= 50) {
    warnings.push(
      `Poorly conditioned mixing matrix (condition number κ = ${conditionNumber.toFixed(1)} ≥ 50): unmixing will amplify detector noise strongly.`,
    );
  } else if (conditionNumber >= 20) {
    warnings.push(
      `Moderately elevated mixing matrix condition number (κ = ${conditionNumber.toFixed(1)}): validate unmixing against independent single-stain controls.`,
    );
  }

  return {
    numChannels,
    numFluorophores,
    singularValues,
    rank,
    conditionNumber,
    isRankDeficient,
    isWellConditioned,
    warnings,
  };
}

/**
 * Solve small symmetric positive-definite linear system A x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const aug = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > maxAbs) {
        maxAbs = Math.abs(aug[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }
    const pivot = aug[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = aug[r][col] / pivot;
      for (let c = col; c <= n; c++) {
        aug[r][c] -= factor * aug[col][c];
      }
    }
  }

  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = aug[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= aug[r][c] * x[c];
    }
    x[r] = sum / aug[r][r];
  }
  return x;
}

/**
 * Lawson-Hanson Non-Negative Least Squares (NNLS) solver for min_{x >= 0} || M x - y ||_2^2.
 */
export function solveNnls(M: number[][], y: number[], maxIter = 200): {
  x: number[];
  residualRms: number;
} {
  const m = M.length;
  const n = m > 0 ? M[0].length : 0;
  const x = Array(n).fill(0);
  if (m === 0 || n === 0) return { x, residualRms: 0 };

  const passive = new Set<number>();
  const tol = 1e-9;

  for (let iter = 0; iter < maxIter; iter++) {
    // Gradient w = M^T (y - M x)
    const r = Array(m).fill(0);
    for (let i = 0; i < m; i++) {
      let pred = 0;
      for (let j = 0; j < n; j++) pred += M[i][j] * x[j];
      r[i] = y[i] - pred;
    }

    let bestIdx = -1;
    let bestGrad = tol;
    for (let j = 0; j < n; j++) {
      if (passive.has(j)) continue;
      let wj = 0;
      for (let i = 0; i < m; i++) wj += M[i][j] * r[i];
      if (wj > bestGrad) {
        bestGrad = wj;
        bestIdx = j;
      }
    }
    if (bestIdx === -1) break;
    passive.add(bestIdx);

    // Inner loop: solve unconstrained least squares on passive set
    for (let inner = 0; inner < maxIter; inner++) {
      const pList = Array.from(passive).sort((a, b) => a - b);
      const k = pList.length;
      if (k === 0) break;

      const G: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
      const rhs: number[] = Array(k).fill(0);
      for (let a = 0; a < k; a++) {
        const colA = pList[a];
        for (let i = 0; i < m; i++) rhs[a] += M[i][colA] * y[i];
        for (let b = a; b < k; b++) {
          const colB = pList[b];
          let s = 0;
          for (let i = 0; i < m; i++) s += M[i][colA] * M[i][colB];
          G[a][b] = s;
          G[b][a] = s;
        }
      }

      // Slight Tikhonov regularization fallback ONLY if singular inside passive set
      let sSol = solveLinearSystem(G, rhs);
      if (!sSol) {
        for (let a = 0; a < k; a++) G[a][a] += 1e-8;
        sSol = solveLinearSystem(G, rhs) || Array(k).fill(0);
      }

      const sFull = Array(n).fill(0);
      pList.forEach((col, idx) => {
        sFull[col] = sSol![idx];
      });

      const allPositive = pList.every((col) => sFull[col] > 0);
      if (allPositive) {
        for (let j = 0; j < n; j++) x[j] = sFull[j];
        break;
      }

      // Step toward sFull until hitting zero boundary
      let alpha = Infinity;
      for (const col of pList) {
        if (sFull[col] <= 0) {
          const denom = x[col] - sFull[col];
          if (denom > 1e-14) {
            alpha = Math.min(alpha, x[col] / denom);
          }
        }
      }
      if (!Number.isFinite(alpha)) alpha = 0;
      for (const col of pList) {
        x[col] = x[col] + alpha * (sFull[col] - x[col]);
        if (x[col] <= 1e-10) {
          x[col] = 0;
          passive.delete(col);
        }
      }
    }
  }

  let sqErr = 0;
  for (let i = 0; i < m; i++) {
    let pred = 0;
    for (let j = 0; j < n; j++) pred += M[i][j] * x[j];
    sqErr += (y[i] - pred) ** 2;
  }
  const residualRms = Math.sqrt(sqErr / m);
  return { x, residualRms };
}

/**
 * Perform spectral crosstalk correction / NNLS unmixing on observed fluorescence records
 * using an experimentally calibrated mixing matrix M.
 *
 * Preserves original observations without mutating input data.
 */
export function unmixObservations(
  observations: Record<string, number>[],
  channels: string[],
  fluorophores: string[],
  mixingMatrix: number[][],
  unstainedBaseline: Record<string, number>,
  method: 'nnls' | 'linear-ols' = 'nnls',
): UnmixingResult {
  const diag = analyzeMixingMatrixConditioning(mixingMatrix);
  const warnings = [...diag.warnings];

  const correctedRows: Record<string, number>[] = [];
  const residualRmsPerRow: number[] = [];

  for (const obs of observations) {
    const y = channels.map((ch) => Math.max(0, (obs[ch] ?? 0) - (unstainedBaseline[ch] ?? 0)));

    let sol: number[];
    let rms: number;

    if (diag.isRankDeficient) {
      // Do NOT claim reliable unmixing for rank-deficient systems; return NaN-safe zeros with explicit warning
      sol = fluorophores.map(() => 0);
      rms = Math.sqrt(y.reduce((a, v) => a + v * v, 0) / Math.max(1, y.length));
    } else if (method === 'linear-ols') {
      const k = fluorophores.length;
      const m = channels.length;
      const G: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
      const rhs: number[] = Array(k).fill(0);
      for (let a = 0; a < k; a++) {
        for (let i = 0; i < m; i++) rhs[a] += mixingMatrix[i][a] * y[i];
        for (let b = a; b < k; b++) {
          let s = 0;
          for (let i = 0; i < m; i++) s += mixingMatrix[i][a] * mixingMatrix[i][b];
          G[a][b] = s;
          G[b][a] = s;
        }
      }
      sol = solveLinearSystem(G, rhs) || fluorophores.map(() => 0);
      let sq = 0;
      for (let i = 0; i < m; i++) {
        let pred = 0;
        for (let j = 0; j < k; j++) pred += mixingMatrix[i][j] * sol[j];
        sq += (y[i] - pred) ** 2;
      }
      rms = Math.sqrt(sq / Math.max(1, m));
    } else {
      const res = solveNnls(mixingMatrix, y);
      sol = res.x;
      rms = res.residualRms;
    }

    const rowObj: Record<string, number> = {};
    fluorophores.forEach((fl, idx) => {
      rowObj[fl] = Math.round(sol[idx] * 100) / 100;
    });
    correctedRows.push(rowObj);
    residualRmsPerRow.push(Math.round(rms * 100) / 100);
  }

  return {
    channels,
    fluorophores,
    conditionNumber: Number.isFinite(diag.conditionNumber)
      ? Math.round(diag.conditionNumber * 100) / 100
      : Infinity,
    matrixRank: diag.rank,
    expectedRank: fluorophores.length,
    isWellConditioned: diag.isWellConditioned,
    warnings,
    originalRows: observations.map((r) => ({ ...r })),
    correctedRows,
    residualRmsPerRow,
  };
}
