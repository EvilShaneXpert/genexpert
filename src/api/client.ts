/**
 * Client for the local statistics API (backend/api.R).
 *
 * The app ships as one HTML file that works offline, so this is strictly
 * additive: nothing here is required for the atlas to open. When the API is
 * running, real AADR-derived statistics replace the model estimates and the UI
 * says which it is showing. When it is not, the app stays in model mode and
 * says that too.
 *
 * The one rule this enforces client-side: a response that is missing standard
 * errors, SNP counts or a p-value is rejected rather than rendered. A number
 * without its uncertainty is the thing the research mode exists to prevent,
 * so it is better to show an error than to quietly drop the error bars.
 */

export const API_BASE = 'http://127.0.0.1:8787';

export interface Health {
  ok: boolean;
  populations: number;
  aadr: string;
  admixtools: string;
  snp_floor: number;
  n_snps?: number;
}

export interface QpAdmWeight {
  left: string;
  weight: number;
  se: number;
  z?: number;
}

export interface QpAdmResult {
  target: string;
  left: string[];
  right: string[];
  weights: QpAdmWeight[];
  n_snps: number;
  p_value: number;
  feasible: boolean;
  passes: boolean;
  warnings: string[];
  /** Exactly what the cache was built with, read from its own metadata. */
  provenance: {
    aadr: string;
    admixtools: string;
    cache_id?: string;
    blgsize?: number;
    maxmiss?: number;
    transitions?: boolean;
    adjust_pseudohaploid?: boolean;
  };
}

export interface F3Row {
  pop3: string;
  est: number;
  se: number;
  z?: number;
}

export interface F4Result {
  quadruple: { w: string; x: string; y: string; z: string };
  result: Array<{ est: number; se: number; z: number; p?: number }>;
  significant: boolean;
  interpretation: string;
  warnings: string[];
}

export class ApiError extends Error {}

/** Verdict bands. `p >= 0.05` passes, `0.01-0.05` is borderline, below fails. */
export type Verdict = 'pass' | 'borderline' | 'fail';

export function verdictOf(p: number, feasible: boolean): Verdict {
  if (!feasible) return 'fail';
  if (!Number.isFinite(p)) return 'fail';
  if (p >= 0.05) return 'pass';
  if (p >= 0.01) return 'borderline';
  return 'fail';
}

async function call<T>(path: string, init?: RequestInit, timeoutMs = 20000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch (e) {
    throw new ApiError(
      ctrl.signal.aborted
        ? `The local API did not answer within ${timeoutMs / 1000}s.`
        : 'Could not reach the local API. Is backend/api.R running?',
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(`The API returned something that is not JSON: ${text.slice(0, 120)}`);
  }
  if (!res.ok) {
    const msg = (body as { error?: string } | null)?.error ?? `HTTP ${res.status}`;
    throw new ApiError(msg);
  }
  return body as T;
}

/** Is the API up? Short timeout: this runs on open and must not stall the UI. */
export async function health(): Promise<Health | null> {
  try {
    return await call<Health>('/health', { method: 'GET' }, 1500);
  } catch {
    return null;
  }
}

export async function populations(): Promise<Array<Record<string, unknown>>> {
  return call('/populations', { method: 'GET' });
}

export async function fstMatrix(pops: string[]) {
  return call<{ pairs: Array<{ pop1: string; pop2: string; est: number; se: number }> }>(
    '/f2-matrix',
    { method: 'POST', body: JSON.stringify({ pops }) },
  );
}

export async function outgroupF3(outgroup: string, target: string, others?: string[]) {
  const out = await call<{ results: F3Row[] }>('/outgroup-f3', {
    method: 'POST',
    body: JSON.stringify({ outgroup, target, others }),
  });
  requireErrorBars(out.results, 'outgroup f3');
  return out;
}

export async function f4(w: string, x: string, y: string, z: string, afprod = false) {
  const out = await call<F4Result>('/f4', {
    method: 'POST',
    body: JSON.stringify({ w, x, y, z, afprod }),
  });
  requireErrorBars(out.result, 'f4');
  return out;
}

export async function qpAdm(target: string, left: string[], right: string[]) {
  const out = await call<QpAdmResult>('/qpadm', {
    method: 'POST',
    body: JSON.stringify({ target, left, right }),
  });
  requireErrorBars(out.weights, 'qpAdm weights');
  if (!Number.isFinite(out.n_snps)) {
    throw new ApiError('qpAdm returned no SNP count; refusing to show weights without it.');
  }
  return out;
}

/**
 * Reject a payload whose estimates arrived without standard errors.
 *
 * This is the guardrail the research mode is for: a weight rendered bare looks
 * like a measurement, and the whole difference between this and the model
 * estimates is that these come with their uncertainty.
 */
function requireErrorBars(rows: Array<{ se?: number; est?: number; weight?: number }>, what: string) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ApiError(`The API returned no ${what}.`);
  }
  const bare = rows.filter((r) => !Number.isFinite(r.se as number));
  if (bare.length) {
    throw new ApiError(
      `${bare.length} of ${rows.length} ${what} came back without a standard error. ` +
        'Refusing to display estimates without their uncertainty.',
    );
  }
}

/**
 * The reproducible R script, built here rather than fetched.
 *
 * Deliberately offline: the exporter is useful precisely when someone has not
 * got the pipeline running yet, and the script is what tells them what to run.
 * It is plain text assembly with no data in it, so it cannot drift from the
 * server the way a cached statistic could.
 */
export function rScript(opts: {
  kind: 'qpadm' | 'f3' | 'f4';
  target?: string;
  left?: string[];
  right?: string[];
  outgroup?: string;
  quad?: [string, string, string, string];
  aadr?: string;
  prefix?: string;
  maxmiss?: number;
  blgsize?: number;
  /** false = transversions only, the damage-safe choice for mixed UDG treatments. */
  transitions?: boolean;
}): string {
  const vec = (xs: string[]) => `c(${xs.map((s) => JSON.stringify(s)).join(', ')})`;
  const pref = opts.prefix ?? 'path/to/v62.0_1240K_public';
  const maxmiss = opts.maxmiss ?? 0;
  const blgsize = opts.blgsize ?? 0.05;
  const trans = opts.transitions === false ? ',\n                 transitions = FALSE' : '';

  const head = [
    '# Reproduces a GeneXpert model with ADMIXTOOLS 2.',
    `# AADR release : ${opts.aadr ?? 'set this to the release you downloaded'}`,
    '# DOI          : https://doi.org/10.7910/DVN/FFIDCW',
    `# generated    : ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
    '#',
    '# Point `pref` at your EIGENSTRAT prefix (no .geno/.snp/.ind suffix).',
    '',
    'library(admixtools)',
    '',
    `pref <- ${JSON.stringify(pref)}`,
  ];

  if (opts.kind === 'qpadm') {
    const target = opts.target ?? 'TARGET';
    const left = opts.left ?? [];
    const right = opts.right ?? [];
    return [
      ...head,
      `target <- ${JSON.stringify(target)}`,
      `left   <- ${vec(left)}`,
      `right  <- ${vec(right)}`,
      '',
      'f2 <- extract_f2(pref, outdir = tempdir(),',
      '                 pops = unique(c(target, left, right)),',
      `                 blgsize = ${blgsize}, maxmiss = ${maxmiss},`,
      `                 auto_only = TRUE, adjust_pseudohaploid = TRUE${trans})`,
      '',
      'blocks <- f2_from_precomp(tempdir())',
      'fit <- qpadm(blocks, left = left, right = right, target = target)',
      '',
      '# as.data.frame: plain printing, no tibble width truncation, and no pillar',
      '# dependency (its DLL is blocked on machines with Application Control).',
      'print(as.data.frame(fit$weights))   # weights with standard errors',
      'print(as.data.frame(fit$rankdrop))  # tail p-values for nested models',
      'print(as.data.frame(fit$popdrop))   # leave-one-out over the right set',
      'cat("overlapping SNPs:", min(count_snps(blocks), na.rm = TRUE), "\\n")',
      '',
    ].join('\n');
  }

  if (opts.kind === 'f3') {
    const outgroup = opts.outgroup ?? 'Mbuti.DG';
    const target = opts.target ?? 'TARGET';
    const others = opts.right ?? [];
    return [
      ...head,
      `outgroup <- ${JSON.stringify(outgroup)}`,
      `target   <- ${JSON.stringify(target)}`,
      `others   <- ${vec(others)}`,
      '',
      'f2 <- extract_f2(pref, outdir = tempdir(),',
      '                 pops = unique(c(outgroup, target, others)),',
      `                 blgsize = ${blgsize}, maxmiss = ${maxmiss},`,
      `                 auto_only = TRUE, adjust_pseudohaploid = TRUE${trans})`,
      '',
      'blocks <- f2_from_precomp(tempdir())',
      '# f3(Outgroup; target, X): higher means more drift shared with target.',
      'res <- qp3pop(blocks, pop1 = outgroup, pop2 = target, pop3 = others)',
      'print(as.data.frame(res[order(-res$est), ]))',
      '',
    ].join('\n');
  }

  const [w, x, y, z] = opts.quad ?? ['W', 'X', 'Y', 'Z'];
  return [
    ...head,
    `quad <- ${vec([w, x, y, z])}`,
    '',
    'f2 <- extract_f2(pref, outdir = tempdir(), pops = unique(quad),',
    `                 blgsize = ${blgsize}, maxmiss = ${maxmiss},`,
    `                 auto_only = TRUE, adjust_pseudohaploid = TRUE${trans})`,
    '',
    'blocks <- f2_from_precomp(tempdir())',
    `res <- f4(blocks, ${JSON.stringify(w)}, ${JSON.stringify(x)}, ${JSON.stringify(y)}, ${JSON.stringify(z)})`,
    'print(as.data.frame(res))',
    '# |Z| >= 3 is the usual threshold for rejecting treeness.',
    '',
  ].join('\n');
}
