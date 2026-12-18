/**
 * Render a shareable summary card to a PNG.
 *
 * Drawn on an offscreen canvas rather than screenshotting the DOM: no extra
 * dependency, and the card can be laid out for sharing instead of mirroring
 * whatever the window happened to look like.
 *
 * Every number on the card comes from the same functions the app shows on
 * screen. The footer carries the caveat with it, because a card is the part
 * most likely to be seen with no app around it.
 */
import { COMPONENT_META, fst } from '../data/index.ts';
import type { Component, Population } from '../types/genetics.ts';

const W = 1000;
const BG = '#0B0F19';
const PANEL = '#121A2A';

function sortedMix(p: Population): Array<[Component, number]> {
  return (Object.entries(p.mix) as Array<[Component, number]>)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Stacked ancestry bar. */
function bar(ctx: CanvasRenderingContext2D, p: Population, x: number, y: number, w: number, h: number) {
  let cx = x;
  for (const [comp, pct] of sortedMix(p)) {
    const seg = (pct / 100) * w;
    ctx.fillStyle = COMPONENT_META[comp]?.color ?? '#475569';
    ctx.fillRect(cx, y, Math.max(1, seg), h);
    cx += seg;
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

function legend(
  ctx: CanvasRenderingContext2D,
  p: Population,
  x: number,
  y: number,
  maxRows = 5,
  width = 300,
): number {
  ctx.font = '15px ui-sans-serif, system-ui, sans-serif';
  let cy = y;
  for (const [comp, pct] of sortedMix(p).slice(0, maxRows)) {
    ctx.fillStyle = COMPONENT_META[comp]?.color ?? '#475569';
    roundRect(ctx, x, cy - 9, 11, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(COMPONENT_META[comp]?.label ?? comp, x + 19, cy);
    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, x + width, cy);
    ctx.textAlign = 'left';
    cy += 25;
  }
  return cy;
}

function frame(ctx: CanvasRenderingContext2D, h: number, title: string, subtitle: string) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, h);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 34px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(title, 44, 62);
  ctx.fillStyle = '#64748b';
  ctx.font = '16px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(subtitle, 44, 90);
}

function footer(ctx: CanvasRenderingContext2D, h: number, note: string) {
  ctx.fillStyle = '#334155';
  ctx.fillRect(44, h - 62, W - 88, 1);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(note, 44, h - 38);
  ctx.fillStyle = '#475569';
  ctx.fillText('GeneXpert · model estimates, not measured population data', 44, h - 18);
}

function download(cv: HTMLCanvasElement, name: string) {
  const a = document.createElement('a');
  a.download = name;
  a.href = cv.toDataURL('image/png');
  a.click();
}

/** Card for two populations side by side. */
export function exportComparison(a: Population, b: Population) {
  // Height follows the content: two blocks of a name, a bar and three legend
  // rows, the second ending at y=550, plus room for the footer. At 560 the
  // footer rule was drawn straight through the lower legend.
  const h = 660;
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = W * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  frame(ctx, h, `${a.name}  vs  ${b.name}`, 'Genetic distance and ancestry side by side');

  const d = fst(a, b);
  const verdict =
    d < 0.005 ? 'Nearly identical' : d < 0.02 ? 'Close' : d < 0.05 ? 'Related' : d < 0.1 ? 'Distant' : 'Very distant';

  ctx.fillStyle = PANEL;
  roundRect(ctx, 44, 118, 300, 110, 14);
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.font = '14px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('MODEL FST', 64, 148);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 44px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(d.toFixed(4), 64, 194);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(verdict, 64, 218);

  let y = 290;
  for (const p of [a, b]) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 19px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(p.name, 44, y);
    bar(ctx, p, 44, y + 12, W - 88, 22);
    legend(ctx, p, 44, y + 60, 3);
    y += 150;
  }

  footer(ctx, h, 'FST is estimated from modelled ancestry, not computed from genotypes.');
  download(cv, `phyloatlas-${a.id}-vs-${b.id}.png`);
}

/** Card for one population. */
export function exportPopulation(p: Population, closest: Array<[Population, number]>) {
  // Six legend rows from y=226 end at 351; anything taller is dead space on a
  // card meant to be shared.
  const h = 440;
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = W * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  frame(ctx, h, p.name, `${p.era} · ${p.kind === 'ancient' ? p.age ?? 'ancient' : p.subRegion ?? p.macroRegion}`);

  // The card is two columns from here down, so the bar has to stay inside the
  // left one: at full width it ran straight through the first row of the
  // closest-populations list and hid its distance.
  const COL = 460;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 19px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('Ancestral admixture', 44, 150);
  bar(ctx, p, 44, 166, COL, 26);
  legend(ctx, p, 44, 226, 6, COL - 20);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 19px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('Closest populations', 540, 150);
  ctx.font = '15px ui-sans-serif, system-ui, sans-serif';
  let cy = 180;
  for (const [q, d] of closest.slice(0, 6)) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(q.name, 540, cy);
    ctx.fillStyle = '#38bdf8';
    ctx.textAlign = 'right';
    ctx.fillText(d.toFixed(4), W - 44, cy);
    ctx.textAlign = 'left';
    cy += 26;
  }

  footer(ctx, h, 'Ancestry proportions are model estimates from published studies.');
  download(cv, `phyloatlas-${p.id}.png`);
}

/** Card for a user's own uploaded sample. */
export function exportUserSample(
  name: string,
  verdict: string,
  fitDistance: number,
  matches: Array<{ name: string; distance: number }>,
) {
  // Up to eight match rows from y=266 at 27px each end at 455, which left no
  // room under 520 for the footer.
  const h = 560;
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = W * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  frame(ctx, h, name, 'Closest populations in the atlas');

  ctx.fillStyle = PANEL;
  roundRect(ctx, 44, 118, 300, 100, 14);
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.font = '14px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('FIT', 64, 148);
  ctx.fillStyle = '#e879f9';
  ctx.font = '700 38px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(fitDistance.toFixed(4), 64, 188);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(verdict, 200, 188);

  ctx.font = '16px ui-sans-serif, system-ui, sans-serif';
  let cy = 266;
  for (const m of matches.slice(0, 8)) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(m.name, 44, cy);
    ctx.fillStyle = '#38bdf8';
    ctx.textAlign = 'right';
    ctx.fillText(m.distance.toFixed(4), W - 44, cy);
    ctx.textAlign = 'left';
    cy += 27;
  }

  footer(ctx, h, 'Distances are to this app’s model coordinates, which are not Global25 values.');
  download(cv, `phyloatlas-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);
}
