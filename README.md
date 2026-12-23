# GeneXpert

An interactive atlas of human population genetic structure: 245 populations
(28 ancient, 217 modern) across 9 macro-regions and 33 sub-regions, drawn as a
zoomable network with modelled F<sub>ST</sub> distances, admixture pathways and a
three-tier ancestry workbench (formal qpAdm, closest populations, and an
exploratory mixture fit).

## Live version

Runs in the cloud — nothing to install:

- **App:** <https://evilshanexpert.github.io/genexpert/> — auto-deployed from
  `main` on every push (see `.github/workflows/deploy.yml`).
- **Formal qpAdm backend:** `GeneXpert_qpAdm_Colab.ipynb`, opened in Google
  Colab, runs real qpAdm (ADMIXTOOLS 2) on the public AADR v66 dataset against
  your own raw DNA.
- **Functions and formulas:** [`FUNCTIONS.md`](FUNCTIONS.md).

## Running it locally

Double-click **`GeneXpert.bat`**. It opens the built app in its own window with
no tabs or address bar.

The build is a single self-contained `dist/index.html`, so it also works by
double-clicking that file directly — no web server, no internet connection
(only the Inter webfont is remote, and it falls back cleanly).

To rebuild after changing the source:

```
npm install
npm run build
```

For development with hot reload: `npm run dev`.
To run the checks: `npm test` (76 assertions across three suites).

## What it does

- **Semantic zoom.** Opens on 9 regions. Zoom in or click to open sub-regions,
  then individual populations. *Expand all* pins everything open; any real zoom
  across a threshold hands control back to semantic zoom.
- **Inspector.** Click a node for its ancestry donut, its closest modern and
  ancient populations with exact distances, what it was formed from, what it
  contributed to, and a dated historical note.
- **Comparison.** Shift-click two nodes, or use *Compare*. Shows shared ancestry,
  a component-by-component mirror chart, and the shortest genetic bridge between
  them — a Dijkstra path over each population's six nearest neighbours.
- **Research mode (Tier 1).** Formal qpAdm against real genotypes —
  block-jackknife standard errors, a SNP count and a model p-value, the one layer
  that can *reject* a model. It runs against a local qpAdm server, or hands you
  the exact R script (and a ready-made Colab notebook) to run on your own AADR
  download. Offline it computes nothing and says so: it never shows a model
  estimate dressed up as qpAdm. A negative weight, or p below 0.05, fails.
- **Admixture Lab (Tier 3, exploratory).** Pick a target and 2–4 sources and a
  non-negative least squares solver fits weights, or sweep every combination from
  a source pool and rank the models by residual. For Punjabis it independently
  recovers roughly 58% Indus Periphery + 30% Steppe_MLBA + 12% Iran_N, close to
  the published model. It is a distance fit with no rejection test, so it can
  overfit; it defers to Tier 1.
- **Ancestry layers.** Highlight any of 13 ancestral layers and the nodes
  recolour by how much of it they carry.
- **Import.** Load your own G25 coordinates or qpAdm output as CSV to work with
  real numbers instead of the built-in estimates.
- **Ask AI.** A helper that answers questions in plain English — "how related are
  Finns and Greeks?", "which Europeans have the most steppe ancestry?" — and
  works the app when asked. See below.

## How the numbers work

Each population carries an ancestry vector over 18 components. F<sub>ST</sub> is
not measured from genotypes — it is modelled from those vectors on a calibrated
drift tree:

```
FST(X,Y) ≈ ancestryDistance(X,Y)
         + (driftX + driftY) · independentShare
         + SUBCOMPONENT_FLOOR
```

`ancestryDistance` is a quadratic form over a pairwise drift-distance matrix
derived from the tree. `independentShare` applies a shared-drift correction:
two populations with near-identical ancestry descend from a recent common
ancestor, so most of their drift cancels rather than adding.
`SUBCOMPONENT_FLOOR` covers structure finer than 18 components can resolve —
English and French differ by only ~0.0003 of component ancestry, but their
published F<sub>ST</sub> is ~0.004, and the remainder is real.

The three constants, and the four out-of-Africa branch lengths in the drift
tree, were fitted by sweeping for the lowest mean relative error across the
published pairs below, subject to two constraints: each heavily drifted
population's nearest neighbour must stay inside its own group, and the deep
nodes must stay inside their own published ranges.

Both constraints bind, and both are there because the unconstrained fit is
worse science. Without the first, `MIN_DRIFT_SHARE` goes to ~0.8 and Quechua
end up closer to Kazakhs than to Aymara. Without the second, the `JOM` and
`AASI` branches stretch until Han-Japanese and Punjabi-English land exactly on
their published values — at lengths that put Jomon as far from Han as Yoruba
are. Those two branches are therefore left unfitted, and their two pairs stay
the least accurate in the set.

Calibration against published values (`src/utils/geneticsMath.test.ts`):

| Pair | Model | Published | Error |
|---|---|---|---|
| English – Yoruba | 0.1537 | ~0.153 | 0.5% |
| English – Northern Han | 0.1095 | ~0.11 | 0.4% |
| Yoruba – Northern Han | 0.1912 | ~0.19 | 0.6% |
| English – French | 0.0040 | ~0.004 | 0.6% |
| Northern Han – Japanese | 0.0060 | ~0.008 | 25% |
| Papuan – Northern Han | 0.1389 | ~0.14 | 0.8% |
| Sardinian – English | 0.0219 | ~0.02 | 9.5% |
| Punjabi – English | 0.0258 | ~0.03 | 14% |

Mean relative error is 6.4%. Five of the eight pairs land within 1%. The three
that do not are the ones with no lever that does not damage something else:
Han-Japanese and Punjabi-English ride the unfitted `JOM` and `AASI` branches,
and Sardinian-English turns on the ANF-to-steppe distance, which cannot move
without dragging the English pairs with it. Expect worse than any of this for
small, heavily drifted groups that no published figure pins down.

The per-pair tolerances in the test file sit just above the fitted error, so
retuning the constants cannot quietly make any one pair worse, and a summary
check holds the mean relative error under 7% so no pair can be improved by
trading another away. Four further checks in the dataset suite hold the deep
nodes inside their ranges, so that trade cannot be made silently either.

Ancient genomes often rank closer to a population than its living neighbours do.
That is not a bug — they have had less time to accumulate drift of their own, so
their F<sub>ST</sub> to everyone is lower. The inspector says so in place.

## Views

Three ways of drawing the same 245 populations, switched from the header.

**Network** — the force-directed web. Positions are chosen for legibility, so
read the *edges*, not the gaps between nodes. Semantic zoom opens regions into
sub-regions into populations.

**PCA plot** — fixed axes, where a point's position *is* its coordinates. The
clines are real and two plots of the same axes are directly comparable. Pick
which axes to draw; axis 1 separates East Asian from West African ancestry
(37% of the variance), axis 2 West Eurasian from African (30%), axis 3 South
Asian from Northeast Asian.

**World map** — each population at its approximate homeland, with ancient
genomes at their excavation sites, drawn on Natural Earth coastlines. Useful for
seeing where genetics and geography disagree: Hungarians sit with their
neighbours rather than with other Uralic speakers, and Malagasy sit far from the
Austronesian cline they belong to. Basal Eurasian and AASI are absent because
they are inferred lineages that were never sampled anywhere.

Markers are ancestry pies. Hover or select one to draw great-circle arcs to its
three nearest neighbours — the same rule the network view uses — plus dashed
arrows from its ancient sources, which is where the steppe and Iran_N routes
into South Asia become legible. Comparing two populations traces the whole
shortest chain between them across the map, not just a line joining the ends.
Turning on an ancestry layer tints every marker by how much of it they carry.

Groups from one region share coordinates closely enough to land on one pixel, so
overlapping markers fan into a ring with a line back to the true spot; zoom in
and they settle onto it. The Levantine communities and the South Indian ones are
the clearest cases.

The coastlines, country borders and the whole basemap ship inside the file:
there is no API key and no network request, which is what lets the app work by
double-clicking it offline. The AI helper below is the one exception, and it
asks before downloading anything.

Latitude and longitude for all 245 populations live in `src/data/geography.ts`,
as one tested table rather than being split across the two population files, so
there is a single place to correct a location.

**Tree** — a neighbour-joining tree of whatever the filters leave visible,
rebuilt as you change them. Neighbour joining rather than UPGMA because FST
carries each population's own drift as a terminal branch: a clock method reads
that as an early split and sinks drifted isolates to the root. Here Onge comes
out with a terminal branch of 0.201 against about 0.002 for mainstream European
populations, which is the honest reading. Branch length is FST and is never
converted to years.

## Offspring simulator

Pick two populations — or one of your own plotted samples — and it shows the
expected first-generation child.

The autosomal half is exact and needs no estimation: a child takes one of each
chromosome pair from each parent, so its expected genome-wide ancestry is the
mean of theirs. What the app will not do is dress that up as an individual. A
real child scatters around the expectation through recombination, and there is
no linkage map here to model the spread, so no range is shown and the word
throughout is "expected".

Uniparental markers are not averaged, because they are not inherited that way:
the Y passes father to son intact and mtDNA passes from the mother to every
child. So the child carries one parent's Y and the other's mtDNA, and the swap
button changes exactly those two lines and nothing else.

The interesting output is the midpoint pull: averaging the coordinates and
listing the nearest real populations. An English × Northern Han child lands
closest to Khanty, Uyghur, Kazakh, Sámi and Uzbek — people who actually live
between the two.

## Coordinates, and why they are not Global25

The app works in a 25-dimensional coordinate space, the shape the G25 tools
expect. The built-in coordinates are **not** Global25 values and are never
labelled as such.

Global25 is a specific published dataset. Inventing 25 plausible numbers per
population would produce a solver whose distances agree with nothing, while
looking authoritative — so the coordinates here are derived from the model
instead. The ancestry distance between two populations is a quadratic form over
the component drift matrix:

```
ancestryDistance(a, b) = -1/2 (w_a - w_b)^T D (w_a - w_b)
```

Both mixes sum to 1, so the difference vector sums to zero, which is exactly the
condition under which that equals `(w_a-w_b)^T G (w_a-w_b)` for the
double-centred Gram matrix `G = -1/2 J D J`. Eigendecomposing the 18x18 `G`
gives a linear map whose plain Euclidean distance reproduces the ancestry
distance **exactly**, in 17 dimensions. The test suite checks this to 1e-15 and
confirms all 217 modern populations keep the same nearest neighbour.

The cloud is then rotated onto its own principal axes. A rotation about the
centroid is an isometry, so no distance changes; it only points the axes where
the data actually varies, which is what makes the PCA plot readable.

Embedding FST itself was tried first and abandoned. FST here is ancestry
distance plus each population's own drift, and drift is a terminal branch: it
lengthens every distance involving one population and nothing else, which has no
low-dimensional Euclidean embedding. Classical MDS of the FST matrix reproduced
large distances well and wrecked small ones — backwards, since small distances
are what "closest match" means. Nearest-neighbour agreement was 33%. Drift is
reported separately instead, as the founder-effect metric.

## Plot my DNA

Your result is laid out in three tiers, most rigorous first, and each is labelled
as such on screen:

1. **Formal qpAdm** — the source of truth (Research mode, above). The only layer
   with error bars and a rejection test; it is the authority, and Tiers 2 and 3
   only ever explore.
2. **Closest populations** — your nearest reference groups by distance, inside one
   coordinate space.
3. **Exploratory mixture** — a percentage breakdown fitted to your coordinates.
   Useful, but it has no rejection test and can overfit, so the app says so and
   tells you to defer to Tier 1.

Takes two kinds of paste, and keeps each inside one space, because a distance
between a real G25 vector and a model vector is not merely imprecise — it is
meaningless. Nothing is uploaded; the paste is parsed in the page.

**Ancestry percentages** from any admixture calculator, as `Label,Component,Percent`
rows or a wide table. These go through the same projection as every built-in
population, so the distances and rankings are exact.

**G25 coordinates** — your own row plus the source rows you want to model
against, no header line, at least 8 numbers each. The fit runs entirely in your
space, the way Vahaduo works: weights on the simplex, a distance, and the
standard verdict (under 0.02 is a close fit). Where your source labels name
populations this atlas also has, the fitted weights carry over to model space
and your sample is drawn on the graph with a glowing ring. Where under half the
weight matches, the app says it cannot place you and leaves the fit standing on
its own.

## Uniparental haplogroups and founder effects

The inspector shows Y-DNA and mtDNA breakdowns, and a founder-effect reading.

Each haplogroup follows a single line of descent — father's father's father, or
mother's mother's mother — out of the thousands of ancestors a person has at
that depth. It can disagree sharply with the autosomal ancestry shown above it,
and when it does neither is wrong: they answer different questions. Hungarians
carry almost none of the Y lineage that tracks Uralic speech elsewhere; Parsis
carry Iranian male lines and South Asian female ones; Tuareg male lines are
Amazigh while half of maternal lines are sub-Saharan.

Entries are of two kinds, and the app always says which:

- **Surveyed** (142 populations) — published counts for that group.
- **Regional pattern** (75) — no study has broken that group out on its own, so
  the figures are the surrounding region's. The group very likely resembles
  them, but that has not been shown, and every one of these carries a warning
  saying so. Groups known to differ from their region — Samaritans, Druze,
  Parsis, Kalash, Onge, Ainu, Ju|'hoansi, Yakut — rest on surveys of their own,
  and a test enforces that.

The founder-effect indicator is read off drift, which already measures how far a
population has moved by chance rather than by admixture — which is what a
founder effect is. No separate endogamy figure is invented. Bands are cut on the
drift distribution of the dataset itself, and the extremes come out where the
literature puts them: Surui and Karitiana highest, then Onge, Samaritans and
Kalash.

## What the model cannot resolve

Two limits are real, not fixable by picking better numbers, and shown in the app
rather than hidden.

**Incomplete source lists.** The "Formed from" arrows point at ancient genomes,
and a component with no ancient proxy gets no arrow. Four genomes were added to
close the largest gaps — Ballito Bay A for Khoe-San, Shum Laka for Central
African, Hoabinhian and Man Bac for mainland Southeast Asian — which took Khoe
(Nama) from 15% to 93% explained and Khasi and Mizo to 100%.

Two gaps remain and cannot be closed, because the genomes do not exist. There is
no ancient DNA on the lineage leading to modern West Africans: Shum Laka is the
one ancient sample from the region and it turned out **not** to be ancestral to
them, which is why it is wired to the Central African component instead. And
ancient DNA does not survive in the New Guinea highlands. So Yoruba, Igbo, Mende
and the Bantu-speaking populations have no source arrow at all, and the inspector
says exactly that and why, rather than showing a partial list as the whole story.

**Populations modelled identically (34 across 13 groups).** At 18 components,
Yoruba, Igbo, Esan, Mende and Akan carry the same vector, as do English, northern
German and Czech, and Quechua, Aymara and Mapuche. The published work this
dataset follows does not separate them this way, and inventing a difference
would be inventing data. Their F<sub>ST</sub> therefore comes from drift alone.
The inspector says so and tells you to treat their ordering as unresolved.

Both are enforced by tests, so neither can be quietly dropped.

Three more, from the new views:

- Coordinates are the model's own, not Global25, so they will not line up with a
  G25 spreadsheet. Load real G25 to work in that space.
- The PCA plot leaves drift out by construction, so a heavily drifted population
  sits with its relatives rather than off on its own. The founder-effect reading
  in the inspector is where that information lives.
- 75 of the 217 haplogroup profiles are regional patterns rather than surveys of
  the named group, each marked in the UI.

## Scope of the dataset

Every entry is a population that exists as a reference group in published
genetic literature: HGDP, the 1000 Genomes panels, the Simons Genome Diversity
Project, the Estonian Biocentre collection, or a named study population. Groups
are ethnic, linguistic, national or tribal.

**Per-caste, per-jati and per-sect ancestry figures are deliberately not
included.** Published models cover only a small fraction of such communities, so
the rest would be invented numbers wearing the dress of measurement. Where a
community *is* a long-standing published reference population and endogamy is
the documented reason it is studied — Druze, Samaritans, Parsis, Kalash — it is
included and labelled as such. The import feature exists so that anyone holding
real data can load it rather than rely on estimates.

Every group also averages over real internal variation; a national or regional
label is a convenience, not a claim that its members are genetically uniform.

## Layout

```
src/
  types/genetics.ts        18 components and the core interfaces
  utils/
    geneticsMath.ts        drift tree, FST model, NNLS, Dijkstra
    geneticsMath.test.ts   26 checks
    layout.ts              one-shot d3-force layout, edge computation
  data/
    components.ts          component metadata, lineage colours, layers
    ancientPopulations.ts  28 ancient genomes
    modernPopulations.ts   217 modern populations
    index.ts               validation, clusters, caches, derived sources
    dataset.test.ts        33 integrity and sanity checks
  ai/
    names.ts               atlas names, demonyms and spellings
    lookups.ts             what the AI helper can look up and do
    agent.ts               prompt, grammar, command loop, figure check
    engine.ts              WebLLM in a worker, pinned and hash-checked
    agent.test.ts          17 checks
  store/useAtlas.ts        Zustand state
  components/              NetworkCanvas, InspectorDrawer, ComparisonBar,
                           AdmixtureLabModal, FilterSidebar, DataImport, charts
```

The graph is Canvas 2D rather than SVG so that frame cost stays flat at 241
nodes. The force layout runs once at module load and is then static, so panning
and zooming never re-solve it.

## Ask AI

A small language model (Qwen3.5, 4B parameters, 4-bit) runs **in the visitor's own
browser** on WebGPU, through WebLLM. There is no key, no account and no server:
after a one-time download the questions never leave the computer.

It is not the source of any figure. It picks a command; the app runs that command
with the same functions the panels use; the model explains the result in plain
words. A grammar admits only real commands, a question that names a population
must be looked up before it can be answered, and every figure in the answer is
checked against the lookup text — anything the atlas did not supply is flagged on
screen. Each answer lists what it looked up, and each of those opens the same
thing in the app, so no claim has to be taken on trust.

It also drives the atlas: *show me the Basques*, *highlight steppe ancestry*,
*switch to the map*, *open the lab*. Those only run when the question asks for
something on screen.

What it will not do: invent a population the atlas does not have (caste, clan and
sect names included), present a modelled distance as a measurement, or answer
without looking first. It still words things clumsily sometimes, so the chips under each answer are the
check. A smaller 2B model was tried and dropped: asked where haplogroup R1b is
common, it answered from steppe-ancestry percentages, as confidently as if it
were right.

The 2.4 GB download comes from jsDelivr, Hugging Face and GitHub,
pinned to a revision and verified against SRI hashes before anything runs; it is
kept in the browser for next time and can be deleted from the same panel. Nothing
loads until the visitor asks for it, so the rest of the app is untouched — and
without WebGPU the panel says so plainly instead of failing.

A laptop usually has two graphics chips, and the browser may pick the weaker
one, which can take the download and still not run the model. The helper tries a
real request before it reports itself ready, so that turns into one plain
sentence at the start rather than an error in the middle of a conversation. On
Windows, Settings → System → Display → Graphics can point the browser at the
faster card.

## Tours

Four guided walkthroughs (the `Tours` button): the steppe expansion, the making of
South Asia, the Mediterranean and Levantine crossroads, and out of Africa. Each step
switches view, selects the population under discussion and turns on the relevant
ancestry layer; layers the tour switched on are switched back off when you leave.
Arrow keys step through, Escape leaves. Narratives live in `src/data/tours.ts`.

## Pedigree sandbox

The offspring simulator has a second mode: four grandparents instead of two parents,
for modelling a quarter-this quarter-that background. The two parents are derived from
the grandparents, so everything downstream — donut, bars, nearest populations — is
unchanged. The Y chromosome still descends from the paternal grandfather and mtDNA
from the maternal grandmother.

`Simulate siblings` plots three siblings of the same pedigree. Siblings differ because
each inherits a different draw of its grandparents' segments; the spread used here
matches the measured genome-wide figure of about 3.7% (Visscher et al. 2006). It
perturbs each grandparent independently rather than simulating recombination, so the
scale of sibling variation is right and the fine correlation structure is not.

## Adaptive traits

The inspector shows published frequencies for six well-studied alleles (`LCT`, `EPAS1`,
Duffy-null, `HbS`, `EDAR`, `ALDH2`) — for the 33 populations where a study actually
typed them, which is 13% of the atlas. Everyone else gets an explicit "no published
frequency" rather than a regional guess, because these alleles can swing sharply over
short distances. Data and sources are in `src/data/traits.ts`.
