# GeneXpert: functions and formulas

A reference for what each part of the app does and the maths behind it. The
formulas were read from the source (`src/utils/geneticsMath.ts`, `coords.ts`,
`nj.ts`, `offspring.ts`, `src/data/coordinates.ts`, `src/components/ResearchPanel.tsx`,
and the `pipeline/` + `backend/` scripts), not from memory. The ADMIXTOOLS 2
statistics are the published ones; the app calls that tool and does not
reimplement it.

## 0. Data model

Each population is a vector of **18 ancestry components** (percentages summing to
100) plus a **drift** value (how isolated or bottlenecked it is). The dataset has
245 populations, 28 of them ancient.

```
w_X = (w_1 … w_18),  w_i >= 0,  sum w_i = 1     ancestry vector of population X
drift(X) >= 0                                    population-specific isolation
D[a][b]                                          drift distance between components
                                                 a and b along a fitted tree
```

## 1. Distance and FST layer (`geneticsMath.ts`)

FST is **modelled** from the ancestry vectors, not measured. The tree is
calibrated against published FST pairs (1000 Genomes, HGDP, Lazaridis 2016) to
about +/-20%.

| Function | Formula |
|---|---|
| `euclidean` | `sqrt( sum ((a_c - b_c)/100)^2 )` |
| `cosine` | `1 - (a . b) / (||a|| ||b||)` |
| `ancestryDistance` | `A(a,b) = max(0, -1/2 * dT D d)`,  `d = w_a - w_b` |
| `modelFst` | see below |

```
shared      = exp( -A / 0.03 )                   SHARED_DRIFT_SCALE
independent = 1 - (1 - 0.27) * shared            MIN_DRIFT_SHARE = 0.27
trim(x)     = x > 0 ? max(0.0005, x - 0.0015) : 0
FST(a,b)    = A(a,b) + [trim(drift_a) + trim(drift_b)] * independent + 0.00225
                                                 SUBCOMPONENT_FLOOR
```

Close relatives (Quechua and Aymara) share most of their drift, so it cancels
between them. Distant populations drifted independently, so their drift adds in
full. The constant floor covers fine-scale structure that 18 components cannot
resolve (English and French differ by about 0.0003 in component ancestry, but
their published FST is about 0.004).

## 2. Network, shortest path and tree views

**kNN graph + Dijkstra** (`buildKnnGraph`, `shortestPath`). The app builds it with
`k = 6`.

```
edge(a,b) exists if b in 6-nearest(a) or a in 6-nearest(b),  weight = FST(a,b)
path(s,t) = argmin over chains of  sum FST(edge)          (binary-heap Dijkstra)
```

**Neighbour-Joining tree** (`nj.ts`, Saitou & Nei 1987). Descriptive, not a dated
phylogeny.

```
r_i      = sum_k d(i,k)
Q(i,j)   = (m-2) * d(i,j) - r_i - r_j             join the minimum-Q pair
delta    = (r_i - r_j) / (m-2)
len_i    = max(0, (d_ij + delta) / 2)
len_j    = max(0, (d_ij - delta) / 2)
d(u,k)   = 1/2 [ d(i,k) + d(j,k) - d(i,j) ]
last two clusters: each branch = max(0, d) / 2
```

Negative branch lengths are clamped to 0 because FST is not additive. Lengths are
in FST units, never years. NJ is used instead of UPGMA because drift is a
terminal branch; UPGMA would read it as an early split and push isolates (Kalash,
Onge) toward the root.

## 3. Coordinate space (scatter / PCA view)

The built-in 25-D coordinates are **not Global25**. They are an exact
eigen-embedding of the model's own ancestry distance (`coordinates.ts`). Load
real G25 (Plot my DNA, or CSV import) to work in that published space.

```
G = -1/2 * J D J,   J = I - (1/18) 11T       (double-centred Gram matrix)
G = V L VT                                   (Jacobi eigenvalues on 18x18)
x = L^(1/2) VT w     =>   ||x_a - x_b|| = sqrt(A(a,b))  exactly, in <= 18 dims
```

Drift is excluded (it has no low-dimensional Euclidean embedding) and is reported
separately as the bottleneck metric. The axes are then centred and rotated onto
principal axes, so the two plotted axes are real, fixed and comparable between
plots.

## 4. Tier 1: qpAdm (formal, source of truth)

Runs in the Colab notebook via ADMIXTOOLS 2 on AADR v66 (1240K). The core of
`run_qpadm.R`:

```
extract_f2(pref, pops, maxmiss = 0, auto_only = TRUE, adjust_pseudohaploid = TRUE)
f2_from_precomp -> qpadm(f2, left, right, target)
p = rankdrop$p[ f4rank == length(left) - 1 ]
```

Published statistics:

```
f2_unbiased  = (p_A - p_B)^2 - p_A(1-p_A)/(n_A-1) - p_B(1-p_B)/(n_B-1)
f3(C; A,B)   = E[(c - a)(c - b)]
f4(A,B; C,D) = E[(a - b)(c - d)]
model:  f4(target, R0; Rj, Rk) = sum_i w_i * f4(source_i, R0; Rj, Rk),  sum w_i = 1
SE   = block jackknife:  Var = ((g-1)/g) sum_j (theta_-j - theta_bar)^2
```

The degrees of freedom and the jackknife block size come from ADMIXTOOLS; the app
does not reimplement them.

**Verdict rules (as written in code):**

- *Colab script* (`run_qpadm.R`): `p < 0.01` rejected, `p < 0.05` borderline,
  otherwise not rejected. Warns below 100,000 SNPs.
- *In-app Research mode* (`verdictOf`): `p >= 0.05` pass, `0.01 <= p < 0.05`
  borderline, `p < 0.01` fail. **Any negative weight is infeasible and fails
  regardless of p.** 100,000-SNP floor warning (`SNP_FLOOR`).

**Verified South Asian preset (Narasimhan-style):**

- LEFT: `Iran_GanjDareh_N`, `India_100BP` (the AASI proxy), `Russia_Chelyabinsk_MLBA_Sintashta`
- RIGHT: 12 deep outgroups (Mbuti … Karitiana)

**Consumer-DNA pipeline** (`pipeline/`):

```
AncestryDNA .txt -> PLINK:  genotype calls -> .ped/.map
strand align:               flip = complement (A<->T, C<->G) where the reference disagrees
merge:                      plink --bmerge; on conflict drop strand-ambiguous
                            A/T and C/G SNPs and retry
```

## 5. Tier 2: Closest populations

Nearest neighbours ranked by modelled FST, or by Euclidean distance in coordinate
space. A ranking, not a mixture claim.

## 6. Tier 3: Exploratory mixture fits

Two engines. Both are distance fits with **no rejection test**, so they can
overfit. The app labels them as exploratory.

**A) Coordinate fit** (`coords.ts`, G25 / Vahaduo-style):

```
minimise  || target - sum w_s * x_s ||^2    subject to  w_s >= 0,  sum w_s = 1
```

Projected gradient descent (600 iterations, step `0.5 * 0.995^t`). Simplex
projection (Duchi et al. 2008):

```
u = sort_desc(v);  rho = max{ i : u_i - (sum_{j<=i} u_j - 1)/i > 0 }
theta = (sum_{j<=rho} u_j - 1) / rho;   w = max(0, v - theta)
```

Verdict by Euclidean distance d: `< 0.02` close, `< 0.05` reasonable, `< 0.10`
loose, else rejected. `searchCoordModels` is a seeded xorshift Monte-Carlo search
(4000 draws, biased index `floor(rnd*rnd*n)`), so it is deterministic.

**B) Component-space fit** (`fitAdmixture`, qpAdm-style but not qpAdm):

```
minimise || A x - b ||,  x >= 0        (Lawson-Hanson active-set NNLS)
A = [ source component vectors ; 50 * 1T ]   b = [ target ; 50 ]   (sum-to-one row)
weights  = x / sum(x)
distance = sqrt(sum residual^2)        R^2 = 1 - SS_res / SS_tot
< 0.02 excellent, < 0.05 good, < 0.10 poor, else rejected
```

`searchModels` enumerates every 2- or 3-source combination and drops any model
where a source gets <= 2% weight.

## 7. Offspring simulator (`offspring.ts`)

```
child_mix    = (mix_A + mix_B) / 2         expected autosomal ancestry (exact in expectation)
child_coords = (x_A + x_B) / 2
Y-haplogroup <- father only     mtDNA <- mother only     (not averaged)
```

Rounds to whole percent; the largest component absorbs the rounding so the total
is exactly 100. It reports an expectation, not a prediction for an individual:
recombination scatters a real child around it, typically a percent or two per
component for an F1.

## 8. Map and other views (`mapGeo.ts`)

- **Great-circle arc:** d3 `geoInterpolate`, 48 steps (spherical interpolation).
- **Angular distance:** haversine,
  `theta = 2 * asin( sqrt( sin^2(dphi/2) + cos(phi1) cos(phi2) sin^2(dlambda/2) ) )`.
  Used instead of acos-of-dot-product, which loses precision for nearby points.
- **Spiderfy** separates overlapping markers; **timeline** filters by date;
  **karyogram** is a chromosome view; **story tour** is a guided walkthrough;
  **CSV / G25 import** reads rows like `Label,0.012,-0.045,...`.

## 9. AI helper (`src/ai/`)

A small language model (Qwen3.5, 4B parameters, 4-bit) runs in the visitor's
browser on WebGPU, through WebLLM in a worker. It is **not** the source
of any figure: it chooses a command, the app runs that command with the same
functions the panels use, and the model only explains the result.

```
question -> grammar-constrained command   (EBNF built from the command table)
         -> lookups.ts runs it against POPULATIONS / fst / fitAdmixture / ...
         -> result text (plain English, every ancestry spelled out)
         -> model writes "ANSWER: ..." from that text
         -> every figure in the answer is matched against the result text
```

Guards, in `agent.ts`:

- The grammar admits only a real command line or `ANSWER: `, so a malformed or
  invented command cannot reach the app.
- A question that names something in the atlas must be looked up first; the
  model cannot answer from memory on its first turn.
- App controls (`show`, `view`, `highlight`, `filter`, `open`, `reset`) are in a
  separate grammar, offered only when the question asks for something on screen.
- At most 3 rounds of lookups, and repeating a lookup forces the answer.
- `unsupported()` lists decimals, percentages and numbers above 12 in the answer
  that appear nowhere in the lookup text (within rounding). The UI shows them as
  not coming from the atlas.

Name matching (`names.ts`) resolves demonyms, countries and spellings to atlas
entries, reports when a name covers several entries, and refuses to map caste,
clan or sect names onto any population.

Loading ends with a request the size of a real one, through the same
grammar-constrained path. A card that reports a device, takes the 2.4 GB
download and then gives out — common on the weaker of a laptop's two graphics
chips — fails there, in plain words, instead of returning a WebAssembly error on
the visitor's first question.

The library is fetched from a pinned URL and checked against an SRI hash before
it is run; the model's config, tokenizer and compiled library are pinned to a
revision and hash-checked by WebLLM. Nothing is loaded until the visitor opts in,
and the questions themselves never leave the page.

## Honest limits

- The reference set is public data, so some populations are thin. The South Asian
  AASI proxy is a single Andamanese genome (n=1).
- On open data the split between Iran_N-related and Steppe ancestry is loose (both
  carry related CHG ancestry). The overall AASI share and total West-Eurasian
  share are the robust parts.
- FST, the coordinates, the tree and the Tier-3 fits are all derived from the
  app's 18-component model. They are internally exact but only as good as that
  model. Tier 1 (qpAdm on real genotypes) is the part that can reject a model.
- No real G25 coordinates are bundled, by design: where a reliable value does not
  exist, the app does not invent one.
- The AI helper's figures come from the atlas, but its wording is a small model's
  and can still be wrong. Every answer lists what it looked up, so it can be
  checked in one click.
- Not a medical or legal ancestry test. Read every result with its error bars.
