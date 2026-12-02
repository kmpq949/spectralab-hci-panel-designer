import React, { useState } from 'react';
import { Download, ExternalLink, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { triggerFileDownload } from '@/reporting';
import type { AntibodyInventoryItem } from '@/types';

const MANUFACTURER_SEARCH_PORTALS = [
  {
    name: 'Cell Signaling Technology',
    buildUrl: (q: string) => `https://www.cellsignal.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    name: 'Abcam',
    buildUrl: (q: string) => `https://www.abcam.com/en-us/search?keywords=${encodeURIComponent(q)}`,
  },
  {
    name: 'BioLegend',
    buildUrl: (q: string) => `https://www.biolegend.com/en-us/search-results?Keywords=${encodeURIComponent(q)}`,
  },
  {
    name: 'Thermo Fisher / Invitrogen',
    buildUrl: (q: string) => `https://www.thermofisher.com/search/results?query=${encodeURIComponent(q)}`,
  },
  {
    name: 'Proteintech',
    buildUrl: (q: string) => `https://www.ptglab.com/search/?search=${encodeURIComponent(q)}`,
  },
  {
    name: 'BD Biosciences',
    buildUrl: (q: string) => `https://www.bdbiosciences.com/en-us/search-results?searchKey=${encodeURIComponent(q)}`,
  },
  {
    name: 'Jackson ImmunoResearch',
    buildUrl: (q: string) => `https://www.jacksonimmuno.com/catalog/search?q=${encodeURIComponent(q)}`,
  },
  {
    name: 'Biotium',
    buildUrl: (q: string) => `https://biotium.com/?s=${encodeURIComponent(q)}`,
  },
];

interface AntibodyFinderViewProps {
  inventory: AntibodyInventoryItem[];
}

export const AntibodyFinderView: React.FC<AntibodyFinderViewProps> = ({ inventory }) => {
  const [target, setTarget] = useState('');
  const [species, setSpecies] = useState('Human');
  const [conjugate, setConjugate] = useState('Alexa Fluor 647');
  const [application, setApplication] = useState('IF / ICC');

  const queryString = [target, species, conjugate, application].filter(Boolean).join(' ').trim();
  const localMatches = inventory.filter((item) => {
    const t = target.trim().toLowerCase();
    const c = conjugate.trim().toLowerCase();
    return (
      (!t || item.target.toLowerCase().includes(t) || item.productName.toLowerCase().includes(t)) &&
      (!c || item.fluorophore.toLowerCase().includes(c))
    );
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Antibody Conjugate Finder
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Search your local laboratory inventory first, or open clearly labeled external manufacturer catalogs. SpectraLab never fabricates catalog numbers, validation claims, or prices.
        </p>
      </div>

      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>
          Privacy protection: SpectraLab NEVER transmits your confidential panel design to external APIs. Clicking a manufacturer link opens a standard browser search tab only when you explicitly choose to do so.
        </span>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block text-slate-500 mb-1">Target Protein</label>
          <input
            type="text"
            placeholder="e.g. Cleaved Caspase-3, Ki67, γH2AX"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-slate-500 mb-1">Reactive Species</label>
          <input
            type="text"
            value={species}
            onChange={(e) => setSpecies(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-slate-500 mb-1">Desired Conjugate / Dye</label>
          <input
            type="text"
            value={conjugate}
            onChange={(e) => setConjugate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-slate-500 mb-1">Application</label>
          <input
            type="text"
            value={application}
            onChange={(e) => setApplication(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h3 className="text-sm font-semibold">
          External Manufacturer Search Portals (Live Catalog Access Not Bundled — Verify Product Datasheets)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {MANUFACTURER_SEARCH_PORTALS.map((portal) => (
            <a
              key={portal.name}
              href={portal.buildUrl(queryString || 'immunofluorescence antibody')}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 hover:border-brand-500 hover:bg-brand-50/40 dark:hover:bg-brand-950/30 flex items-center justify-between"
            >
              <span className="font-semibold">{portal.name}</span>
              <ExternalLink className="w-3.5 h-3.5 text-brand-600" />
            </a>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <h3 className="text-sm font-semibold">
          Matches in Local Laboratory Inventory ({localMatches.length})
        </h3>
        {localMatches.length === 0 ? (
          <p className="text-xs text-slate-500">
            No matching reagents in your local Laboratory Inventory yet. Add verified antibodies or import your lab CSV in the Laboratory Inventory tab.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
                <tr>
                  <th className="px-3 py-2">Target</th>
                  <th className="px-3 py-2">Clone / Host / Isotype</th>
                  <th className="px-3 py-2">Fluorophore</th>
                  <th className="px-3 py-2">Manufacturer &amp; Cat#</th>
                  <th className="px-3 py-2">Validated Apps</th>
                  <th className="px-3 py-2">Verified Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {localMatches.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-semibold">{item.target}</td>
                    <td className="px-3 py-2">
                      {item.clone} · {item.host} {item.isotype}
                    </td>
                    <td className="px-3 py-2">{item.fluorophore}</td>
                    <td className="px-3 py-2 font-mono">
                      {item.manufacturer} {item.catalogNumber}
                    </td>
                    <td className="px-3 py-2">{item.validatedApplications}</td>
                    <td className="px-3 py-2">{item.verificationDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

interface LabInventoryViewProps {
  inventory: AntibodyInventoryItem[];
  onSaveItem: (item: AntibodyInventoryItem) => void;
  onDeleteItem: (id: string) => void;
}

export const LabInventoryView: React.FC<LabInventoryViewProps> = ({
  inventory,
  onSaveItem,
  onDeleteItem,
}) => {
  const [form, setForm] = useState({
    productName: '',
    target: '',
    clone: '',
    host: 'Rabbit',
    isotype: 'IgG',
    fluorophore: 'Alexa Fluor 647',
    catalogNumber: '',
    manufacturer: '',
    validatedSpecies: 'Human',
    validatedApplications: 'IF/ICC',
    manufacturerUrl: '',
    verificationDate: new Date().toISOString().slice(0, 10),
    unitPriceUsd: '',
    notes: '',
  });
  const [msg, setMsg] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.target.trim()) return;
    const item: AntibodyInventoryItem = {
      id: `ab-${Date.now()}`,
      productName: form.productName.trim() || `${form.target} (${form.fluorophore})`,
      target: form.target.trim(),
      clone: form.clone.trim(),
      host: form.host.trim(),
      isotype: form.isotype.trim(),
      fluorophore: form.fluorophore.trim(),
      catalogNumber: form.catalogNumber.trim(),
      manufacturer: form.manufacturer.trim(),
      validatedSpecies: form.validatedSpecies.trim(),
      validatedApplications: form.validatedApplications.trim(),
      manufacturerUrl: form.manufacturerUrl.trim(),
      verificationDate: form.verificationDate,
      unitPriceUsd: form.unitPriceUsd.trim() ? Number(form.unitPriceUsd) : null,
      notes: form.notes.trim(),
    };
    onSaveItem(item);
    setForm((prev) => ({ ...prev, productName: '', target: '', clone: '', catalogNumber: '', unitPriceUsd: '', notes: '' }));
    setMsg(`Saved "${item.target} — ${item.fluorophore}" locally to IndexedDB.`);
  };

  const handleImportCsv = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idx = (key: string) => headers.findIndex((h) => h.includes(key));
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const target = cols[idx('target')] || cols[0];
      if (!target) continue;
      const priceRaw = idx('price') >= 0 ? Number(cols[idx('price')]) : NaN;
      onSaveItem({
        id: `ab-imp-${Date.now()}-${i}`,
        productName: (idx('product') >= 0 ? cols[idx('product')] : '') || target,
        target,
        clone: idx('clone') >= 0 ? cols[idx('clone')] || '' : '',
        host: idx('host') >= 0 ? cols[idx('host')] || '' : '',
        isotype: idx('isotype') >= 0 ? cols[idx('isotype')] || '' : '',
        fluorophore: idx('fluor') >= 0 ? cols[idx('fluor')] || '' : '',
        catalogNumber: idx('cat') >= 0 ? cols[idx('cat')] || '' : '',
        manufacturer: idx('manuf') >= 0 ? cols[idx('manuf')] || '' : '',
        validatedSpecies: idx('species') >= 0 ? cols[idx('species')] || '' : '',
        validatedApplications: idx('app') >= 0 ? cols[idx('app')] || '' : '',
        manufacturerUrl: idx('url') >= 0 ? cols[idx('url')] || '' : '',
        verificationDate: new Date().toISOString().slice(0, 10),
        unitPriceUsd: Number.isFinite(priceRaw) ? priceRaw : null,
        notes: idx('note') >= 0 ? cols[idx('note')] || '' : '',
      });
      imported += 1;
    }
    setMsg(`Imported ${imported} antibody inventory records locally from ${file.name}.`);
  };

  const handleExportCsv = () => {
    const header =
      'ProductName,Target,Clone,Host,Isotype,Fluorophore,CatalogNumber,Manufacturer,ValidatedSpecies,ValidatedApplications,ManufacturerURL,VerificationDate,UnitPriceUSD,Notes';
    const rows = inventory.map((i) =>
      [
        i.productName,
        i.target,
        i.clone,
        i.host,
        i.isotype,
        i.fluorophore,
        i.catalogNumber,
        i.manufacturer,
        i.validatedSpecies,
        i.validatedApplications,
        i.manufacturerUrl,
        i.verificationDate,
        i.unitPriceUsd ?? '',
        i.notes,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    triggerFileDownload([header, ...rows].join('\n'), 'spectralab-antibody-inventory.csv', 'text/csv');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Local Laboratory Antibody Inventory
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Stored strictly locally in your browser IndexedDB. Never published or transmitted externally.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import CSV
            <input
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportCsv(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/40 px-3 py-2 text-xs text-brand-800 dark:text-brand-200">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs"
      >
        <input
          type="text"
          required
          placeholder="Target Protein *"
          value={form.target}
          onChange={(e) => setForm({ ...form, target: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
        />
        <input
          type="text"
          placeholder="Fluorophore (e.g. Alexa Fluor 647)"
          value={form.fluorophore}
          onChange={(e) => setForm({ ...form, fluorophore: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
        />
        <input
          type="text"
          placeholder="Manufacturer"
          value={form.manufacturer}
          onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
        />
        <input
          type="text"
          placeholder="Catalog Number"
          value={form.catalogNumber}
          onChange={(e) => setForm({ ...form, catalogNumber: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
        />
        <input
          type="text"
          placeholder="Clone"
          value={form.clone}
          onChange={(e) => setForm({ ...form, clone: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
        />
        <input
          type="text"
          placeholder="Host Species"
          value={form.host}
          onChange={(e) => setForm({ ...form, host: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
        />
        <input
          type="number"
          placeholder="Verified Price USD (optional)"
          value={form.unitPriceUsd}
          onChange={(e) => setForm({ ...form, unitPriceUsd: e.target.value })}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add Reagent
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[11px]">
              <tr>
                <th className="px-3 py-2">Target</th>
                <th className="px-3 py-2">Fluorophore</th>
                <th className="px-3 py-2">Manufacturer &amp; Cat#</th>
                <th className="px-3 py-2">Clone / Host</th>
                <th className="px-3 py-2">Price (USD)</th>
                <th className="px-3 py-2">Verified</th>
                <th className="px-3 py-2">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {inventory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    Your local antibody inventory is empty. Add reagents above or import a lab CSV file.
                  </td>
                </tr>
              ) : (
                inventory.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-semibold">{item.target}</td>
                    <td className="px-3 py-2">{item.fluorophore}</td>
                    <td className="px-3 py-2 font-mono">
                      {item.manufacturer} {item.catalogNumber}
                    </td>
                    <td className="px-3 py-2">
                      {item.clone} ({item.host} {item.isotype})
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {item.unitPriceUsd !== null ? `$${item.unitPriceUsd}` : '—'}
                    </td>
                    <td className="px-3 py-2">{item.verificationDate}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
