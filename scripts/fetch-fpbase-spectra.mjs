#!/usr/bin/env node
/**
 * Reproducible FPbase spectral dataset builder for SpectraLab.
 *
 * Fetches verified, measured excitation/absorption and emission spectra from FPbase
 * (https://www.fpbase.org/graphql/), which publishes data free of copyright restrictions
 * under the FPbase Open Data Policy / CC BY-SA 4.0 attribution terms.
 *
 * Never fabricates or extrapolates Gaussian spectra.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../data/fluorophores');
const FPBASE_GQL = 'https://www.fpbase.org/graphql/';
const DATASET_VERSION = '2026.12-fpbase-v1';

const TARGET_FP_SLUGS = [
  'ebfp2',
  'mtagbfp2',
  'azurite',
  'ecfp',
  'cerulean',
  'mturquoise2',
  'mtfp1',
  'egfp',
  'megfp',
  'sfgfp',
  'emerald',
  'mneongreen',
  'zsgreen',
  'eyfp',
  'venus',
  'citrine',
  'mvenus',
  'mcitrine',
  'morange2',
  'mko2',
  'dsred',
  'tdtomato',
  'tagrfp',
  'mruby3',
  'mapple',
  'mcherry',
  'mscarlet',
  'mscarlet-i',
  'mkate2',
  'mcardinal',
  'mmaroon1',
  'tagrfp657',
  'irfp670',
  'irfp713',
  'mirfp670',
  'mirfp703',
  'dendra2',
  'meos32',
  'kaede',
];

const CURATED_DYE_EXACT_NAMES = new Set([
  // Alexa Fluor & Alexa Fluor Plus
  'Alexa Fluor 350',
  'Alexa Fluor 405',
  'Alexa Fluor 430',
  'Alexa Fluor 488',
  'Alexa Fluor 514',
  'Alexa Fluor 532',
  'Alexa Fluor 546',
  'Alexa Fluor 555',
  'Alexa Fluor 568',
  'Alexa Fluor 594',
  'Alexa Fluor 633',
  'Alexa Fluor 647',
  'Alexa Fluor 660',
  'Alexa Fluor 680',
  'Alexa Fluor 700',
  'Alexa Fluor 750',
  'Alexa Fluor 790',
  'Alexa Fluor Plus 405',
  'Alexa Fluor Plus 488',
  'Alexa Fluor Plus 555',
  'Alexa Fluor Plus 594',
  'Alexa Fluor Plus 647',
  'Alexa Fluor Plus 680',
  'Alexa Fluor Plus 750',
  'Alexa Fluor Plus 800',
  // CF dyes
  'CF 405S',
  'CF 405M',
  'CF 488A',
  'CF 532',
  'CF 555',
  'CF 568',
  'CF 594',
  'CF 633',
  'CF 640R',
  'CF 647',
  'CF 660R',
  'CF 680',
  'CF 750',
  'CF 770',
  'CF405S',
  'CF488A',
  'CF555',
  'CF568',
  'CF594',
  'CF633',
  'CF640R',
  'CF647',
  'CF680',
  'CF750',
  'CF770',
  // ATTO dyes
  'ATTO 390',
  'ATTO 425',
  'ATTO 488',
  'ATTO 514',
  'ATTO 532',
  'ATTO 550',
  'ATTO 565',
  'ATTO 590',
  'ATTO 594',
  'ATTO 633',
  'ATTO 647N',
  'ATTO 655',
  'ATTO 680',
  'ATTO 700',
  'ATTO 740',
  // DyLight dyes
  'DyLight 405',
  'DyLight 488',
  'DyLight 550',
  'DyLight 594',
  'DyLight 633',
  'DyLight 650',
  'DyLight 680',
  'DyLight 755',
  'DyLight 800',
  // Cy dyes
  'Cy2',
  'Cy3',
  'Cy3.5',
  'Cy5',
  'Cy5.5',
  'Cy7',
  // Janelia Fluor
  'JF525',
  'JF549',
  'JF585',
  'JF635',
  'JF646',
  'JFX549',
  'JFX554',
  'JFX646',
  'JFX650',
  'Janelia Fluor 549',
  'Janelia Fluor 646',
  // Abberior / STAR
  'Abberior STAR 488',
  'Abberior STAR 580',
  'Abberior STAR 635P',
  'Abberior STAR ORANGE',
  'Abberior STAR RED',
  'STAR 488',
  'STAR ORANGE',
  'STAR RED',
  'STAR 635P',
  // IRDye
  'IRDye 680RD',
  'IRDye 700DX',
  'IRDye 800CW',
  // Classic organic dyes
  'FITC',
  'Fluorescein',
  'Oregon Green 488',
  'Oregon Green 514',
  'TRITC',
  'Tetramethylrhodamine',
  'Rhodamine Red-X',
  'Rhodamine B',
  'Rhodamine 6G',
  'Texas Red',
  'Texas Red-X',
  'Pacific Blue',
  'Pacific Orange',
  'BODIPY FL',
  'BODIPY 493/503',
  'BODIPY 581/591 C11',
  'BODIPY TMR-X',
  'BODIPY TR-X',
  'BODIPY 650/665',
  // Functional probes
  'DAPI',
  'Hoechst 33342',
  'Hoechst 33258',
  'DRAQ5',
  'Acridine Orange',
  'Propidium Iodide',
  'Calcein',
  'Calcein AM',
  'SYTOX Blue',
  'SYTOX Green',
  'SYTOX Orange',
  'SYTOX Deep Red',
  'LysoTracker Blue DND-22',
  'LysoTracker Green DND-26',
  'LysoTracker Red DND-99',
  'LysoTracker Deep Red',
  'MitoTracker Green FM',
  'MitoTracker Orange CMTMRos',
  'MitoTracker Red CMXRos',
  'MitoTracker Deep Red FM',
  'TMRM',
  'TMRE',
  'JC-1',
  'CellMask Green',
  'CellMask Orange',
  'CellMask Deep Red',
  'CellROX Green',
  'CellROX Orange',
  'CellROX Deep Red',
  'MitoSOX Red',
  'pHrodo Green',
  'pHrodo Red',
]);

async function gql(query) {
  const res = await fetch(FPBASE_GQL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'SpectraLab/0.1.0 (scientific research dataset builder)',
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    throw new Error(`FPbase GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error(`FPbase GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

function cleanSpectrum(raw) {
  if (!Array.isArray(raw)) return [];
  const pts = [];
  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const wl = Number(pair[0]);
    const val = Number(pair[1]);
    if (!Number.isFinite(wl) || !Number.isFinite(val)) continue;
    pts.push([Math.round(wl * 100) / 100, Math.max(0, Math.round(val * 10000) / 10000)]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
}

function peakFromSpectrum(pts) {
  if (!pts.length) return null;
  let best = pts[0];
  for (const p of pts) {
    if (p[1] > best[1]) best = p;
  }
  return Math.round(best[0]);
}

function classifyDye(name) {
  const n = name.toLowerCase();
  if (n.includes('dapi') || n.includes('hoechst') || n.includes('draq') || n.includes('sytox') || n.includes('propidium')) {
    return {
      category: 'functional-probe',
      subcategory: n.includes('propidium') || n.includes('sytox') ? 'live-dead-nuclear' : 'nuclear',
      family: n.includes('hoechst') ? 'Hoechst' : n.includes('sytox') ? 'SYTOX' : 'Nuclear / Viability',
      liveCellCompatible: n.includes('hoechst') || n.includes('draq') ? 'yes' : n.includes('dapi') ? 'limited' : 'yes',
      fixationCompatible: n.includes('dapi') || n.includes('hoechst') || n.includes('draq') ? 'yes' : 'no',
      conjugationAvailable: 'none',
    };
  }
  if (n.includes('calcein') || n.includes('acridine')) {
    return {
      category: 'functional-probe',
      subcategory: 'live-dead-viability',
      family: 'Viability Probe',
      liveCellCompatible: 'yes',
      fixationCompatible: 'no',
      conjugationAvailable: 'none',
    };
  }
  if (n.includes('lysotracker') || n.includes('phrodo')) {
    return {
      category: 'functional-probe',
      subcategory: n.includes('phrodo') ? 'ph-sensitive' : 'lysosomal',
      family: n.includes('phrodo') ? 'pHrodo' : 'LysoTracker',
      liveCellCompatible: 'yes',
      fixationCompatible: n.includes('red dnd-99') ? 'limited' : 'no',
      conjugationAvailable: n.includes('phrodo') ? 'kit-only' : 'none',
    };
  }
  if (n.includes('mitotracker') || n.includes('tmrm') || n.includes('tmre') || n.includes('jc-1') || n.includes('mitosox')) {
    return {
      category: 'functional-probe',
      subcategory: n.includes('mitosox') ? 'ros-mitochondrial' : 'mitochondrial',
      family: n.includes('mitotracker') ? 'MitoTracker' : 'Mitochondrial Probe',
      liveCellCompatible: 'yes',
      fixationCompatible: n.includes('cmxros') || n.includes('cmt') || n.includes('deep red') ? 'limited' : 'no',
      conjugationAvailable: 'none',
    };
  }
  if (n.includes('cellmask') || n.includes('cellbrite') || n.includes('membrite')) {
    return {
      category: 'functional-probe',
      subcategory: 'membrane',
      family: 'Membrane Probe',
      liveCellCompatible: 'yes',
      fixationCompatible: 'limited',
      conjugationAvailable: 'none',
    };
  }
  if (n.includes('cellrox')) {
    return {
      category: 'functional-probe',
      subcategory: 'ros',
      family: 'CellROX',
      liveCellCompatible: 'yes',
      fixationCompatible: n.includes('green') || n.includes('deep red') ? 'limited' : 'no',
      conjugationAvailable: 'none',
    };
  }
  if (n.includes('bodipy 493') || n.includes('bodipy 581')) {
    return {
      category: 'functional-probe',
      subcategory: n.includes('581') ? 'lipid-peroxidation' : 'lipid-droplet',
      family: 'BODIPY Functional',
      liveCellCompatible: 'yes',
      fixationCompatible: n.includes('493') ? 'yes' : 'no',
      conjugationAvailable: 'none',
    };
  }

  let family = 'Organic Dye';
  if (n.startsWith('alexa fluor plus')) family = 'Alexa Fluor Plus';
  else if (n.startsWith('alexa fluor')) family = 'Alexa Fluor';
  else if (n.startsWith('cf')) family = 'CF Dye';
  else if (n.startsWith('atto')) family = 'ATTO';
  else if (n.startsWith('dylight')) family = 'DyLight';
  else if (n.startsWith('cy')) family = 'Cyanine (Cy)';
  else if (n.startsWith('jf') || n.includes('janelia')) family = 'Janelia Fluor';
  else if (n.includes('abberior') || n.includes('star ')) family = 'Abberior STAR';
  else if (n.includes('irdye')) family = 'IRDye';
  else if (n.includes('bodipy')) family = 'BODIPY';
  else if (n.includes('oregon green')) family = 'Oregon Green';
  else if (n.includes('fitc') || n.includes('fluorescein')) family = 'Fluorescein / FITC';
  else if (n.includes('rhodamine') || n.includes('tritc') || n.includes('tetramethylrhodamine')) family = 'Rhodamine';
  else if (n.includes('texas red')) family = 'Texas Red';
  else if (n.includes('pacific')) family = 'Pacific Dye';

  const kitOnly = family === 'Janelia Fluor' || family === 'BODIPY';
  return {
    category: 'organic-dye',
    subcategory: 'antibody-label',
    family,
    liveCellCompatible: family === 'Janelia Fluor' || family === 'BODIPY' ? 'yes' : 'limited',
    fixationCompatible: 'yes',
    conjugationAvailable: kitOnly ? 'kit-only' : 'pre-conjugated-and-kit',
  };
}

function selectExAndEmSpectra(spectraList) {
  if (!Array.isArray(spectraList)) return { ex: null, em: null, exType: null };
  const exSpec = spectraList.find((s) => s.subtype === 'EX' && Array.isArray(s.data) && s.data.length >= 15);
  const abSpec = spectraList.find((s) => s.subtype === 'AB' && Array.isArray(s.data) && s.data.length >= 15);
  const emSpec = spectraList.find((s) => s.subtype === 'EM' && Array.isArray(s.data) && s.data.length >= 15);
  const chosenEx = exSpec || abSpec || null;
  return {
    ex: chosenEx,
    em: emSpec || null,
    exType: exSpec ? 'EX' : abSpec ? 'AB' : null,
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fetchedAt = new Date().toISOString();

  console.log('1) Fetching dye catalog from FPbase GraphQL...');
  const dyeListData = await gql(`{
    dyes {
      name
      slug
      exMax
      emMax
      extCoeff
      qy
      brightness
      lifetime
      pka
      dye {
        name
        slug
        manufacturer
        url
      }
      spectra {
        subtype
        source
        minWave
        maxWave
        peakWave
        ph
        solvent
        data
      }
    }
  }`);

  const dyeStates = dyeListData.dyes || [];
  const lowerExactSet = new Set([...CURATED_DYE_EXACT_NAMES].map((s) => s.toLowerCase()));
  const selectedDyes = [];
  const seenDyeSlugs = new Set();

  // Fuzzy match helpers for probes whose FPbase names include bound-state suffixes like "DAPI, DNA", "Hoechst 33342, DNA", "JC-1 monomer"
  const probePrefixes = [
    'dapi',
    'hoechst 33342',
    'hoechst 33258',
    'acridine orange',
    'propidium iodide',
    'calcein',
    'sytox ',
    'lysotracker ',
    'mitotracker ',
    'tmrm',
    'tmre',
    'jc-1',
    'bodipy 493',
    'bodipy 581',
    'cellmask',
    'cellrox',
    'mitosox',
    'phrodo',
    'draq5',
    'janelia fluor 549',
    'janelia fluor 646',
    'jf549',
    'jf646',
    'jfx554',
    'jfx650',
    'abberior star',
    'irdye 680',
    'irdye 800',
    'alexa fluor plus',
    'pacific blue',
    'pacific orange',
    'oregon green 488',
    'texas red',
    'tritc',
    'fitc',
    'fluorescein',
  ];

  // Group multi-state dyes by parent dye slug
  const byParentDye = new Map();
  for (const ds of dyeStates) {
    const parentSlug = ds.dye?.slug || ds.slug;
    const parentName = ds.dye?.name || ds.name;
    const nm = (ds.name || '').toLowerCase();
    const pnm = parentName.toLowerCase();
    const isMatch =
      lowerExactSet.has(nm) ||
      lowerExactSet.has(pnm) ||
      probePrefixes.some((pref) => nm.startsWith(pref) || pnm.startsWith(pref));
    if (!isMatch) continue;
    const { ex, em, exType } = selectExAndEmSpectra(ds.spectra);
    if (!ex || !em) continue;

    if (!byParentDye.has(parentSlug)) {
      byParentDye.set(parentSlug, { parentName, parentSlug, manufacturer: ds.dye?.manufacturer || '', url: ds.dye?.url || '', states: [] });
    }
    byParentDye.get(parentSlug).states.push({ ds, ex, em, exType });
  }

  for (const [parentSlug, group] of byParentDye.entries()) {
    if (seenDyeSlugs.has(parentSlug)) continue;
    seenDyeSlugs.add(parentSlug);
    const primary = group.states[0];
    const cls = classifyDye(group.parentName);

    const states = group.states.map(({ ds, ex, em, exType }, idx) => {
      const exPts = cleanSpectrum(ex.data);
      const emPts = cleanSpectrum(em.data);
      const exPeak = ds.exMax ? Math.round(ds.exMax) : peakFromSpectrum(exPts);
      const emPeak = ds.emMax ? Math.round(ds.emMax) : peakFromSpectrum(emPts);
      const ec = Number.isFinite(ds.extCoeff) ? ds.extCoeff : null;
      const qy = Number.isFinite(ds.qy) ? ds.qy : null;
      const brightness =
        Number.isFinite(ds.brightness) ? ds.brightness : ec && qy ? Math.round((ec * qy) / 1000 * 100) / 100 : null;
      const condParts = [];
      if (ex.solvent) condParts.push(`Ex solvent: ${ex.solvent}`);
      if (ex.ph != null) condParts.push(`Ex pH: ${ex.ph}`);
      if (em.solvent && em.solvent !== ex.solvent) condParts.push(`Em solvent: ${em.solvent}`);
      if (em.ph != null && em.ph !== ex.ph) condParts.push(`Em pH: ${em.ph}`);
      return {
        id: ds.slug || `${parentSlug}-state-${idx}`,
        name: ds.name || (idx === 0 ? 'default' : `state-${idx + 1}`),
        exMax: exPeak,
        emMax: emPeak,
        extinctionCoeff: ec,
        quantumYield: qy,
        molecularBrightness: brightness,
        lifetimeNs: Number.isFinite(ds.lifetime) ? ds.lifetime : null,
        pka: Number.isFinite(ds.pka) ? ds.pka : null,
        excitationSpectrumType: exType,
        excitationSpectrum: exPts,
        emissionSpectrum: emPts,
        measurementConditions: condParts.length ? condParts.join('; ') : 'As reported in FPbase source',
        spectrumSources: Array.from(new Set([ex.source, em.source].filter(Boolean))),
      };
    });

    const p0 = states[0];
    selectedDyes.push({
      id: `fpbase-dye-${parentSlug}`,
      slug: parentSlug,
      name: group.parentName,
      manufacturer: group.manufacturer || 'Various / See FPbase source',
      category: cls.category,
      subcategory: cls.subcategory,
      family: cls.family,
      synonyms: states.length > 1 ? states.map((s) => s.name) : [],
      exMax: p0.exMax,
      emMax: p0.emMax,
      extinctionCoeff: p0.extinctionCoeff,
      quantumYield: p0.quantumYield,
      molecularBrightness: p0.molecularBrightness,
      lifetimeNs: p0.lifetimeNs,
      pka: p0.pka,
      photostability: 'Not reported in FPbase dye record — verify manufacturer datasheet',
      phSensitivity: p0.pka != null ? `pKa ${p0.pka}` : 'Not reported in FPbase dye record',
      fixationCompatible: cls.fixationCompatible,
      liveCellCompatible: cls.liveCellCompatible,
      conjugationAvailable: cls.conjugationAvailable,
      measurementConditions: p0.measurementConditions,
      dataSource: 'FPbase',
      sourceDetail: p0.spectrumSources.join(' | ') || 'FPbase curated dye spectrum',
      sourceUrl: `https://www.fpbase.org/dye/${parentSlug}/`,
      datasetVersion: DATASET_VERSION,
      license: 'FPbase Open Data Policy (copyright-free; CC BY-SA 4.0 attribution required)',
      dataCompleteness: 'measured-full',
      isSyntheticEstimate: false,
      defaultStateId: p0.id,
      states,
    });
  }

  console.log(`   -> Selected ${selectedDyes.length} verified full-spectrum dyes/probes from FPbase.`);

  console.log('2) Fetching fluorescent proteins from FPbase GraphQL (single batch query)...');
  const fpResults = [];
  const targetFpSet = new Set(TARGET_FP_SLUGS);
  const fpBatch = await gql(`{
    proteins {
      name
      slug
      aliases
      switchType
      primaryReference { doi year }
      states {
        name
        slug
        exMax
        emMax
        extCoeff
        qy
        brightness
        lifetime
        pka
        isDark
        spectra {
          subtype
          source
          minWave
          maxWave
          peakWave
          ph
          solvent
          data
        }
      }
    }
  }`);

  for (const p of fpBatch.proteins || []) {
    if (!p || !targetFpSet.has((p.slug || '').toLowerCase())) continue;
    if (!Array.isArray(p.states)) continue;
    const validStates = [];
    for (const st of p.states) {
      if (st.isDark) continue;
      const { ex, em, exType } = selectExAndEmSpectra(st.spectra);
      if (!ex || !em) continue;
      const exPts = cleanSpectrum(ex.data);
      const emPts = cleanSpectrum(em.data);
      const exPeak = st.exMax ? Math.round(st.exMax) : peakFromSpectrum(exPts);
      const emPeak = st.emMax ? Math.round(st.emMax) : peakFromSpectrum(emPts);
      const ec = Number.isFinite(st.extCoeff) ? st.extCoeff : null;
      const qy = Number.isFinite(st.qy) ? st.qy : null;
      const brightness =
        Number.isFinite(st.brightness) ? st.brightness : ec && qy ? Math.round((ec * qy) / 1000 * 100) / 100 : null;
      validStates.push({
        id: st.slug || `${p.slug}-${st.name}`,
        name: st.name || 'default',
        exMax: exPeak,
        emMax: emPeak,
        extinctionCoeff: ec,
        quantumYield: qy,
        molecularBrightness: brightness,
        lifetimeNs: Number.isFinite(st.lifetime) ? st.lifetime : null,
        pka: Number.isFinite(st.pka) ? st.pka : null,
        excitationSpectrumType: exType,
        excitationSpectrum: exPts,
        emissionSpectrum: emPts,
        measurementConditions:
          [ex.ph != null ? `pH ${ex.ph}` : null, ex.solvent || null].filter(Boolean).join('; ') ||
          'Aqueous buffer (FPbase)',
        spectrumSources: Array.from(new Set([ex.source, em.source].filter(Boolean))),
      });
    }
    if (!validStates.length) continue;
    const s0 = validStates[0];
    const refStr = p.primaryReference
      ? `Primary ref (${p.primaryReference.year || ''}) ${p.primaryReference.doi ? `doi:${p.primaryReference.doi}` : ''}`.trim()
      : 'FPbase curated protein record';
    fpResults.push({
      id: `fpbase-fp-${p.slug}`,
      slug: p.slug,
      name: p.name,
      manufacturer: 'Genetically encoded (FPbase)',
      category: 'fluorescent-protein',
      subcategory: p.switchType && p.switchType !== 'b' ? 'photoconvertible-fp' : 'fluorescent-protein',
      family: 'Fluorescent Protein',
      synonyms: Array.isArray(p.aliases) ? p.aliases : [],
      exMax: s0.exMax,
      emMax: s0.emMax,
      extinctionCoeff: s0.extinctionCoeff,
      quantumYield: s0.quantumYield,
      molecularBrightness: s0.molecularBrightness,
      lifetimeNs: s0.lifetimeNs,
      pka: s0.pka,
      photostability: 'See FPbase protein page for bleaching t1/2 under standardized illumination',
      phSensitivity: s0.pka != null ? `pKa ${s0.pka}` : 'See FPbase protein page',
      fixationCompatible: 'limited',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'genetically-encoded',
      measurementConditions: s0.measurementConditions,
      dataSource: 'FPbase',
      sourceDetail: [refStr, ...s0.spectrumSources].filter(Boolean).join(' | '),
      sourceUrl: `https://www.fpbase.org/protein/${p.slug}/`,
      datasetVersion: DATASET_VERSION,
      license: 'FPbase Open Data Policy (copyright-free; CC BY-SA 4.0 attribution required)',
      dataCompleteness: 'measured-full',
      isSyntheticEstimate: false,
      defaultStateId: s0.id,
      states: validStates,
    });
  }

  console.log(`   -> Selected ${fpResults.length} verified full-spectrum fluorescent proteins from FPbase.`);

  const allVerified = [...selectedDyes, ...fpResults].sort((a, b) => a.name.localeCompare(b.name));

  // Build explicit peak-only reference records ONLY for requested functional probes / dyes
  // whose full spectra are NOT in our verified FPbase bundle (e.g. Biotium CellBrite/MemBrite
  // or proprietary variants requiring user CSV import). Never generate Gaussian curves as measured data.
  const verifiedNamesLower = new Set(allVerified.map((f) => f.name.toLowerCase()));
  const candidatePeakOnly = [
    {
      id: 'ref-cellbrite-green',
      slug: 'cellbrite-green',
      name: 'CellBrite Green',
      manufacturer: 'Biotium',
      category: 'functional-probe',
      subcategory: 'membrane',
      family: 'CellBrite',
      synonyms: ['DiO-based cytoplasmic membrane stain'],
      exMax: 484,
      emMax: 501,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Biotium datasheet',
      phSensitivity: 'See Biotium datasheet',
      fixationCompatible: 'limited',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (manufacturer nominal specification; full spectrum not redistributed)',
      dataSource: 'Biotium Product Specification (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled due to proprietary redistribution terms; import CSV from Biotium Spectra Viewer for quantitative modeling.',
      sourceUrl: 'https://biotium.com/product/cellbrite-cytoplasmic-membrane-labeling-kits/',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-membrite-fix-640-660',
      slug: 'membrite-fix-640-660',
      name: 'MemBrite Fix 640/660',
      manufacturer: 'Biotium',
      category: 'functional-probe',
      subcategory: 'membrane',
      family: 'MemBrite Fix',
      synonyms: ['MemBrite Fix Far-Red'],
      exMax: 642,
      emMax: 660,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Biotium datasheet',
      phSensitivity: 'See Biotium datasheet',
      fixationCompatible: 'yes',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (manufacturer nominal specification; full spectrum not redistributed)',
      dataSource: 'Biotium Product Specification (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled due to proprietary redistribution terms; import CSV from Biotium Spectra Viewer for quantitative modeling.',
      sourceUrl: 'https://biotium.com/product/membrite-fix-cell-surface-staining-kits/',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-cell-event-caspase-3-7',
      slug: 'cellevent-caspase-3-7-green',
      name: 'CellEvent Caspase-3/7 Green',
      manufacturer: 'Thermo Fisher Scientific',
      category: 'functional-probe',
      subcategory: 'apoptosis-caspase',
      family: 'CellEvent',
      synonyms: ['DEVD-nucleic acid binding caspase reporter'],
      exMax: 502,
      emMax: 530,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Thermo Fisher datasheet',
      phSensitivity: 'See Thermo Fisher datasheet',
      fixationCompatible: 'yes',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (DNA-bound activated state; import measured CSV from Thermo Fisher SpectraViewer)',
      dataSource: 'Thermo Fisher Scientific Datasheet (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not redistributed without authorization; import user-exported CSV for quantitative spillover modeling.',
      sourceUrl: 'https://www.thermofisher.com/us/en/home/life-science/cell-analysis/fluorophores.html',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-image-it-hypoxia',
      slug: 'image-it-green-hypoxia',
      name: 'Image-iT Green Hypoxia Reagent',
      manufacturer: 'Thermo Fisher Scientific',
      category: 'functional-probe',
      subcategory: 'hypoxia',
      family: 'Image-iT',
      synonyms: ['Hypoxia sensor green'],
      exMax: 488,
      emMax: 520,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Thermo Fisher datasheet',
      phSensitivity: 'Oxygen-dependent (<5% O2)',
      fixationCompatible: 'no',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (hypoxic activated state; import measured spectrum CSV)',
      dataSource: 'Thermo Fisher Scientific Datasheet (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled; import measured CSV for quantitative spillover analysis.',
      sourceUrl: 'https://www.thermofisher.com/order/catalog/product/I14834',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-celltrace-violet',
      slug: 'celltrace-violet',
      name: 'CellTrace Violet',
      manufacturer: 'Thermo Fisher Scientific',
      category: 'functional-probe',
      subcategory: 'cell-tracking',
      family: 'CellTrace',
      synonyms: ['CTV'],
      exMax: 405,
      emMax: 450,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Thermo Fisher datasheet',
      phSensitivity: 'See Thermo Fisher datasheet',
      fixationCompatible: 'yes',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only; import measured CSV for quantitative spillover modeling',
      dataSource: 'Thermo Fisher Scientific Datasheet (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled; import measured CSV for quantitative spillover analysis.',
      sourceUrl: 'https://www.thermofisher.com/order/catalog/product/C34557',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-spider-bgal',
      slug: 'spider-betagal',
      name: 'SPiDER-βGal (SA-β-Gal Probe)',
      manufacturer: 'Dojindo',
      category: 'functional-probe',
      subcategory: 'senescence',
      family: 'SPiDER-βGal',
      synonyms: ['Senescence-associated beta-galactosidase probe'],
      exMax: 520,
      emMax: 545,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Dojindo datasheet',
      phSensitivity: 'Assay performed at pH 6.0 for SA-β-Gal',
      fixationCompatible: 'yes',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (hydrolyzed product); import measured CSV for quantitative modeling',
      dataSource: 'Dojindo Product Specification (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled; import measured CSV for quantitative spillover analysis.',
      sourceUrl: 'https://www.dojindo.com/',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-fluo-4-am',
      slug: 'fluo-4-am',
      name: 'Fluo-4 AM (Ca2+-bound)',
      manufacturer: 'Thermo Fisher Scientific',
      category: 'functional-probe',
      subcategory: 'calcium',
      family: 'Fluo Calcium Indicator',
      synonyms: ['Fluo-4'],
      exMax: 494,
      emMax: 516,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Thermo Fisher datasheet',
      phSensitivity: 'Ca2+-sensitive (Kd ~345 nM)',
      fixationCompatible: 'no',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only (Ca2+-saturated state); import measured CSV for quantitative modeling',
      dataSource: 'Thermo Fisher Scientific Datasheet (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled; import measured CSV for quantitative spillover analysis.',
      sourceUrl: 'https://www.thermofisher.com/order/catalog/product/F14201',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
    {
      id: 'ref-bodipy-fl-c12',
      slug: 'bodipy-fl-c12',
      name: 'BODIPY FL C12 (Fatty Acid Uptake)',
      manufacturer: 'Thermo Fisher Scientific',
      category: 'functional-probe',
      subcategory: 'lipid-uptake',
      family: 'BODIPY Functional',
      synonyms: ['Fatty acid uptake probe'],
      exMax: 505,
      emMax: 511,
      extinctionCoeff: null,
      quantumYield: null,
      molecularBrightness: null,
      lifetimeNs: null,
      pka: null,
      photostability: 'See Thermo Fisher datasheet',
      phSensitivity: 'Lipid-environment sensitive',
      fixationCompatible: 'limited',
      liveCellCompatible: 'yes',
      conjugationAvailable: 'none',
      measurementConditions: 'Peak maxima only; import measured CSV for quantitative modeling',
      dataSource: 'Thermo Fisher Scientific Datasheet (Peak-Only Reference)',
      sourceDetail: 'Full measured spectrum not bundled; import measured CSV for quantitative spillover analysis.',
      sourceUrl: 'https://www.thermofisher.com/order/catalog/product/D3822',
      datasetVersion: DATASET_VERSION,
      license: 'Metadata/peaks reference only — user must supply measured spectrum CSV',
      dataCompleteness: 'peak-only',
      isSyntheticEstimate: false,
      defaultStateId: 'peak-only',
      states: [],
    },
  ].filter((r) => !verifiedNamesLower.has(r.name.toLowerCase()));

  const verifiedJson = JSON.stringify(allVerified);
  const peakOnlyJson = JSON.stringify(candidatePeakOnly, null, 2);
  const sha256 = crypto.createHash('sha256').update(verifiedJson).digest('hex');

  fs.writeFileSync(path.join(OUT_DIR, 'verified-spectra.json'), verifiedJson, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'peak-only-records.json'), peakOnlyJson, 'utf8');

  const manifest = {
    datasetVersion: DATASET_VERSION,
    fetchedAt,
    verifiedFullSpectraCount: allVerified.length,
    verifiedOrganicDyeCount: allVerified.filter((f) => f.category === 'organic-dye').length,
    verifiedFluorescentProteinCount: allVerified.filter((f) => f.category === 'fluorescent-protein').length,
    verifiedFunctionalProbeCount: allVerified.filter((f) => f.category === 'functional-probe').length,
    multiStateFluorophoreCount: allVerified.filter((f) => f.states.length > 1).length,
    peakOnlyReferenceCount: candidatePeakOnly.length,
    verifiedSpectraSha256: sha256,
    sources: [
      {
        name: 'FPbase',
        url: 'https://www.fpbase.org/',
        api: 'https://www.fpbase.org/graphql/',
        citation: 'Lambert, TJ (2019) FPbase: a community-editable fluorescent protein database. Nature Methods. 16, 277-278. doi:10.1038/s41592-019-0352-8',
        license: 'FPbase Open Data Policy (copyright-free for non-commercial and commercial use; CC BY-SA 4.0 attribution required)',
        redistributionAuthorized: true,
      },
      {
        name: 'Manufacturer Peak-Only Reference Entries',
        url: 'https://www.thermofisher.com/us/en/home/life-science/cell-analysis/fluorophores.html',
        license: 'Peak maxima metadata only; full spectra NOT redistributed — user CSV import supported',
        redistributionAuthorized: false,
      },
    ],
  };

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log('\nDataset manifest:', JSON.stringify(manifest, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
