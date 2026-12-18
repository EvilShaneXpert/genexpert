# Your own DNA → qpAdm

Turns a raw AncestryDNA download into ancient admixture proportions, using the
same AADR + ADMIXTOOLS 2 backend as the rest of GeneXpert. This is the
IllustrativeDNA-style workflow, run locally on your machine.

```
AncestryDNA.txt ──1──▶ mysample.{map,ped} ──plink──▶ mysample.bed
                                                          │
AADR eigenstrat ──────▶ aadr_subset.bed ◀────────────────┤ 2: align + flip
                                                          ▼
                                                     merged.bed ──3──▶ qpAdm %
```

Three scripts here do the bug-prone parts and are each self-tested
(`--self-test` / synthetic data). The PLINK conversions and the AADR download
are standard commands you run between them.

## What you need once

- **PLINK 1.9** — one `plink.exe`, from <https://www.cog-genomics.org/plink/1.9/>.
  Put it on your PATH.
- **R + admixtools 2** — already installed for this project (see
  [backend/README.md](../backend/README.md) for the paths and `R_LIBS_USER`).
  The AADR→PLINK conversion below also needs the **`genio`** R package
  (`install.packages("genio")`).
- **AADR 1240K** — the free Allen Ancient DNA Resource, from
  <https://reich.hms.harvard.edu/allen-ancient-dna-resource-aadr-downloadable-genotypes-present-day-and-ancient-dna-data>.
  Current release v66.p1: `v66.p1_1240K.aadr.patch.PUB.geno` (7.1 GB), `.snp` (78 MB),
  `.ind` (1 MB) and `v66.p1_1240K.aadr.PUB.anno` (13 MB). Download once.

## Step 1 — your file to PLINK

```powershell
python -I pipeline/ancestrydna_to_plink.py --in AncestryDNA.txt --out mysample --name ME
plink --file mysample --make-bed --out mysample
```

## Prepare the AADR panel (once)

**Do not convert the whole panel.** The 1240K release has ~23,000 individuals;
loading them all into R would need on the order of 100 GB of RAM. Convert only
the populations your models use. `packedancestrymap_to_plink` takes a `pops`
list (matched against the 3rd column of the `.ind`), reads just those
individuals, and writes the `.fam` with the **population as FID**, which is what
qpAdm groups by later. AADR's `.geno` is the packed format; the function
detects that itself.

```r
pops <- c("Mbuti", "Yoruba", "Papuan", "Han", "Karitiana", "Ami",       # deep outgroups
          "Israel_Natufian", "Turkey_N",
          "Iran_GanjDareh_N", "Russia_Chelyabinsk_MLBA_Sintashta",       # sources
          "India_100BP", "Irula",                                        # AASI proxies (n=1, n=2)
          "Kalash", "Mala", "Kapu", "Punjabi")                           # present-day S Asian
admixtools::packedancestrymap_to_plink("v66.p1_compatibility_HO.aadr.patch.PUB", "aadr_subset", pops = pops)
```

Needs the `genio` package. If Windows Smart App Control blocks its DLL, convert
with `convertf` from EIGENSOFT instead (`genotypename: PACKEDANCESTRYMAP`,
`outputformat: PACKEDPED`, with a `poplistname:` file of the groups above) and
then set FID to the population: copy column 3 of the `.ind` over column 1 of
the `.fam`.

Group ids are specific (`Russia_Chelyabinsk_MLBA_Sintashta`, not `Sintashta`) and
change between releases. List what the panel actually has before you build `pops`:

```bash
awk '{print $3}' v66.p1_1240K.aadr.patch.PUB.ind | sort -u | grep -i sintashta
```

## Step 2 — align and merge

```powershell
python -I pipeline/align_to_aadr.py --sample mysample.bim --ref aadr_subset.bim --out align
```

It prints the three PLINK commands to run (flip, restrict to shared SNPs, merge)
and produces `merged.bed`.

## Step 3 — qpAdm

For an **AADR-only** analysis (no consumer sample) you don't need PLINK at all —
`run_qpadm.R` can point `--pref` straight at the packed AADR prefix and read it
directly. For **your own sample**, use the `merged` prefix from step 2.

One call per model. These are the real v66 1240K group ids (verified present):

```powershell
# Steppe + Iranian farmer, distal (sources + outgroups that exist in 1240K)
Rscript pipeline/run_qpadm.R --pref merged --target ME `
  --left  Iran_GanjDareh_N,Russia_Chelyabinsk_MLBA_Sintashta `
  --right Mbuti,Papuan,Han,Israel_Natufian,Turkey_N
```

Each prints weights ± SE and a model p-value (p ≥ 0.05 = not rejected).

**AASI proxy: `India_100BP` or `Irula` (not Onge).** Onge and Paniya are gone from
v66, but the ~100-BP Great Andamanese genome survives under population label
`India_100BP` (ID `Andaman.SG`, n=1), and the South Indian tribal `Irula` (n=2,
SGDP) is present -- both are usable AASI proxies. (The SGDP/HGDP present-day panel
is here too; the `.SG`/`.DG` suffix sits on the *ID* column, not the population
column, so grep whole lines, not column 3.) HO adds the deep outgroups a real
qpAdm wants (Yoruba, Karitiana, Ami, Mixe, with Mbuti/Papuan/Han). Verified on real
HO data, the Telugu 3-way `Kapu = Iran_GanjDareh_N + India_100BP +
Russia_Chelyabinsk_MLBA_Sintashta` runs and barely fits (p=0.05), but **its weights
are not trustworthy**: with an n=1 AASI proxy and Iran_N/Steppe collinearity
(Steppe already carries Iranian-farmer ancestry) the Iran_N term collapses to ~0
and Steppe inflates to an implausible ~37%. The ANI-ASI *cline* is cleaner here
(Punjabi = Kalash+Mala fits at p=0.81; Telugu Kapu sits ~0.9 toward the ASI end).
**Validated baseline (tuned right set).** I built the Narasimhan-2019 distal right
set in v66 labels and re-ran on real HO data (247,819 SNPs retained):

```powershell
# tuned right set -- reuse verbatim when your own sample is the --target
Rscript pipeline/run_qpadm.R --pref merged --target ME `
  --left  Iran_GanjDareh_N,India_100BP,Russia_Chelyabinsk_MLBA_Sintashta `
  --right Mbuti,Russia_UstIshim_IUP,Russia_Kostenki_UP,Papuan,Han,Russia_Malta_UP,Israel_Natufian,Ethiopia_MotaCave_4500BP,Spain_Magdalenian,Czechia_Gravettian,Belgium_UP,Karitiana
```

The tuning demonstrably helps: for Punjabi the Iranian-farmer weight recovered from
~0 (untuned) to 0.21 +/- 0.07. But the Telugu (Kapu) 3-way still cannot separate
Iran_N from Steppe -- Iran_N sits at ~0 and the model rejects -- because Steppe
(Sintashta) itself carries CHG/Iran-related ancestry, and the AASI proxy is a
single Andamanese genome (n=1) against an n=2 target. Net: AASI (~0.72) and total
West-Eurasian are estimated robustly; the Iran_N-vs-Steppe split is the loose part
on open data, and a single consumer sample will not tighten it. That is the honest
ceiling, and the command above is ready for your file.

## Honest limits

- A ~700k consumer chip overlaps the AADR 1240K panel at **roughly 200k SNPs**;
  qpAdm on one diploid sample has **wide error bars**. The numbers are real but
  looser than a lab result.
- `run_qpadm.R` is verified on **real AADR v66**, not only synthetic data:
  extract_f2 + qpAdm ran directly on the 7 GB packed geno (1,071,990 polymorphic
  SNPs). Sintashta = Yamnaya + Anatolia_N gave 0.61 / 0.39 (matches published
  models); a Swat_IA model with the AASI source left out correctly collapsed to a
  negative weight (p ≈ 1e-70). The strand-align + PLINK-merge chain is verified
  on synthetic data (recovered a planted 0.30 / 0.70).
- At ~1M SNPs qpAdm is **very sensitive**: a distal 2-way model can reject
  (p < 0.05) even with correct point estimates, because tiny misspecifications
  become significant. That is expected, not a pipeline bug — reduce the outgroup
  set or move to the appropriate nested model.
- qpAdm feasibility depends on the right (outgroup) set. If every model is
  rejected, the outgroups are the first thing to vary, not the sources.
