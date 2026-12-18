/**
 * Import your own data, so the built-in estimates can be replaced by real
 * numbers. Accepts two shapes, both plain CSV pasted or dropped in:
 *
 *   1. Ancestry/qpAdm style — `Label,Component,Percent` rows, or a wide table
 *      whose header names the ancestry components.
 *   2. G25-style coordinates — `Label,c1,c2,...` with 20+ numeric columns.
 *      These are not ancestry percentages, so they are used for distances only.
 *
 * Imported populations live alongside the built-in ones for the session.
 */
import { useRef, useState } from 'react';
import { AlertCircle, Check, Upload } from 'lucide-react';
import { COMPONENTS } from '../types/genetics.ts';
import { useAtlas } from '../store/useAtlas.ts';
import type { AncestryVector, Component } from '../types/genetics.ts';

export interface ImportedRow {
  label: string;
  mix?: AncestryVector;
  coords?: number[];
}

export interface ParseResult {
  rows: ImportedRow[];
  kind: 'ancestry' | 'coordinates' | 'unknown';
  warnings: string[];
}

const splitRow = (line: string) => line.split(/[,\t;]/).map((c) => c.trim());

/** Match a header cell to a known component, allowing common aliases. */
const ALIASES: Record<string, Component> = {
  steppe: 'STP', steppe_emba: 'STP', yamnaya: 'STP',
  anatolia_n: 'ANF', anf: 'ANF', anatolian: 'ANF', eef: 'ANF',
  iran_n: 'IRN', iran: 'IRN', levant_n: 'NAT', natufian: 'NAT',
  chg: 'CHG', whg: 'WHG', ehg: 'EHG', ane: 'ANE', aasi: 'AASI',
  jomon: 'JOM', papuan: 'PAP', basal: 'BEU', basal_eurasian: 'BEU',
};

function matchComponent(name: string): Component | null {
  const k = name.trim().toUpperCase();
  if ((COMPONENTS as readonly string[]).includes(k)) return k as Component;
  return ALIASES[name.trim().toLowerCase()] ?? null;
}

export function parseImport(text: string): ParseResult {
  const warnings: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { rows: [], kind: 'unknown', warnings: ['Need a header row and at least one data row.'] };

  const header = splitRow(lines[0]);
  const body = lines.slice(1).map(splitRow);

  // Long format: Label, Component, Percent
  if (header.length === 3 && matchComponent(header[1]) === null && /per|pct|%|weight|value/i.test(header[2])) {
    const byLabel = new Map<string, AncestryVector>();
    for (const cells of body) {
      const comp = matchComponent(cells[1]);
      const v = Number(cells[2]);
      if (!comp || !Number.isFinite(v)) { warnings.push(`Skipped row: ${cells.join(',')}`); continue; }
      const mix = byLabel.get(cells[0]) ?? {};
      mix[comp] = (mix[comp] ?? 0) + v;
      byLabel.set(cells[0], mix);
    }
    return { rows: [...byLabel].map(([label, mix]) => ({ label, mix })), kind: 'ancestry', warnings };
  }

  const mapped = header.slice(1).map(matchComponent);
  const known = mapped.filter(Boolean).length;

  // Wide ancestry table
  if (known >= 3) {
    const rows: ImportedRow[] = [];
    for (const cells of body) {
      const mix: AncestryVector = {};
      let sum = 0;
      mapped.forEach((comp, i) => {
        const v = Number(cells[i + 1]);
        if (comp && Number.isFinite(v) && v > 0) { mix[comp] = v; sum += v; }
      });
      if (!sum) { warnings.push(`No usable values for "${cells[0]}"`); continue; }
      if (Math.abs(sum - 100) > 1) {
        // Accept fractions or near-100 sums by rescaling.
        for (const k of Object.keys(mix) as Component[]) mix[k] = (mix[k]! * 100) / sum;
        warnings.push(`Rescaled "${cells[0]}" from ${sum.toFixed(1)} to 100.`);
      }
      rows.push({ label: cells[0], mix });
    }
    if (known < header.length - 1) {
      warnings.push(`${header.length - 1 - known} column(s) were not recognised as components and were ignored.`);
    }
    return { rows, kind: 'ancestry', warnings };
  }

  // G25-style coordinates
  const numericCols = header.length - 1;
  if (numericCols >= 15) {
    const rows: ImportedRow[] = [];
    for (const cells of body) {
      const coords = cells.slice(1).map(Number);
      if (coords.some((n) => !Number.isFinite(n))) { warnings.push(`Skipped "${cells[0]}": non-numeric value.`); continue; }
      rows.push({ label: cells[0], coords });
    }
    warnings.push(
      'Read as coordinates, not ancestry percentages. These give distances between your own samples, but cannot be broken down into components or compared with the built-in FST model.',
    );
    return { rows, kind: 'coordinates', warnings };
  }

  return {
    rows: [], kind: 'unknown',
    warnings: ['Could not recognise the format. Expected either component columns (STP, ANF, IRN…), a Label/Component/Percent table, or 15+ numeric coordinate columns.'],
  };
}

export default function DataImport() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ParseResult | null>(null);
  const setImportedNote = useAtlas((s) => s.setImportedNote);

  const handle = (text: string) => {
    const r = parseImport(text);
    setResult(r);
    setImportedNote(r.rows.length ? `${r.rows.length} imported (${r.kind})` : null);
  };

  return (
    <div className="mt-6 rounded-lg border border-white/10 bg-white/[.03] p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Use your own data</h2>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
        The built-in figures are estimates. Load a CSV of G25 coordinates or your own qpAdm output to
        work with real numbers instead.
      </p>
      <input
        ref={fileRef} type="file" accept=".csv,.txt,.tsv" className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) handle(await f.text());
          e.target.value = '';
        }}
      />
      <button onClick={() => fileRef.current?.click()}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 py-2 text-xs hover:bg-white/5">
        <Upload size={13} /> Choose a CSV file
      </button>
      <textarea
        placeholder={'…or paste rows here\nLabel,STP,ANF,WHG\nMy_Sample,47,38,15'}
        onChange={(e) => e.target.value.includes('\n') && handle(e.target.value)}
        className="mt-2 h-20 w-full resize-none rounded-lg border border-white/10 bg-slate-800/70 p-2 font-mono text-[11px] text-white placeholder-slate-600"
      />
      {result && (
        <div className="mt-2 space-y-1.5 text-[11px]">
          {result.rows.length > 0 && (
            <div className="flex items-start gap-1.5 text-emerald-300">
              <Check size={13} className="mt-0.5 shrink-0" />
              <span>Read {result.rows.length} row(s) as {result.kind}: {result.rows.slice(0, 4).map((r) => r.label).join(', ')}
                {result.rows.length > 4 ? '…' : ''}</span>
            </div>
          )}
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5 text-amber-300/90">
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
