#!/usr/bin/env node
/**
 * Reference cross-check script comparing bundled FPbase measured spectra peak maxima
 * and spectral bounds against FPbase published metadata.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const verified = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../data/fluorophores/verified-spectra.json'), 'utf8'),
);

const checkNames = [
  'Hoechst 33342',
  'DAPI',
  'Alexa Fluor 488',
  'EGFP',
  'mVenus',
  'Alexa Fluor 555',
  'Alexa Fluor 568',
  'Texas Red',
  'mCherry',
  'Alexa Fluor 647',
  'Alexa Fluor 750',
  'Dendra2',
];

console.log('Fluorophore | Category | Ex Peak (nm) | Em Peak (nm) | EC | QY | Brightness | Ex Points | Em Points | States');
console.log('---|---|---|---|---|---|---|---|---|---');
for (const name of checkNames) {
  const fl = verified.find((f) => f.name.toLowerCase() === name.toLowerCase());
  if (!fl) {
    console.log(`${name} | NOT FOUND`);
    continue;
  }
  const s0 = fl.states[0];
  console.log(
    `${fl.name} | ${fl.category} | ${s0.exMax} | ${s0.emMax} | ${s0.extinctionCoeff ?? 'N/A'} | ${s0.quantumYield ?? 'N/A'} | ${s0.molecularBrightness ?? 'N/A'} | ${s0.excitationSpectrum.length} | ${s0.emissionSpectrum.length} | ${fl.states.length}`,
  );
}
