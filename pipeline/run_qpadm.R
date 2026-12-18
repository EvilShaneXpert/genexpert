#!/usr/bin/env Rscript
#
# Step 3 of the consumer-DNA path: run one qpAdm model on a merged genotype set.
#
# Reads a PLINK (.bed/.bim/.fam) or EIGENSTRAT (.geno/.snp/.ind) prefix, extracts
# f2 blocks for the target + source (left) + outgroup (right) populations, runs
# qpAdm, and prints weights with standard errors and the model p-value.
#
#   Rscript run_qpadm.R --pref merged --target ME \
#       --left  India_IndusPeriphery,Russia_Sintashta_MLBA \
#       --right Mbuti.DG,Russia_Ust_Ishim.DG,Russia_MA1_HG.SG,Han.DG,Papuan.DG,Israel_Natufian
#
# Run it once per model. For the usual two-step South Asian picture that is a
# 2-way (Indus_Periphery + Steppe) and a 3-way (Iran_N + AASI + Steppe); the
# labels above are examples -- use the exact AADR group ids present in your
# merged .fam/.ind (list them: cut -d' ' -f1 merged.fam | sort -u).
#
# adjust_pseudohaploid is on because the consumer target is diploid while most
# AADR ancients are pseudo-haploid; qpAdm must be told so the f2s are comparable.
#
# Needs admixtools. Set R_LIBS_USER if it lives in a user library.

suppressWarnings(suppressMessages({
  if (!requireNamespace("admixtools", quietly = TRUE))
    stop("admixtools not installed. See backend/README.md for the per-user setup.", call. = FALSE)
}))

args <- commandArgs(TRUE)
getopt <- function(flag, default = NULL) {
  i <- match(flag, args)
  if (is.na(i)) return(default)
  if (i == length(args)) stop(flag, " needs a value", call. = FALSE)
  args[i + 1]
}
split_pops <- function(s) if (is.null(s)) character(0) else trimws(strsplit(s, ",")[[1]])

pref   <- getopt("--pref")
target <- getopt("--target")
left   <- split_pops(getopt("--left"))
right  <- split_pops(getopt("--right"))
f2dir  <- getopt("--f2dir", file.path(tempdir(), "qpadm_f2"))
maxmiss <- as.numeric(getopt("--maxmiss", "0"))

if (is.null(pref) || is.null(target) || !length(left) || !length(right))
  stop("need --pref, --target, --left and --right", call. = FALSE)
# qpAdm is only identified with strictly more outgroups than sources.
if (length(right) <= length(left))
  stop(sprintf("need more right (%d) than left (%d) populations", length(right), length(left)),
       call. = FALSE)

pops <- unique(c(target, left, right))
cat("extracting f2 for", length(pops), "populations from", pref, "\n")
admixtools::extract_f2(
  pref, f2dir, pops = pops, maxmiss = maxmiss, auto_only = TRUE,
  adjust_pseudohaploid = TRUE, overwrite = TRUE, verbose = FALSE
)
f2 <- admixtools::f2_from_precomp(f2dir, verbose = FALSE)
nsnps <- as.numeric(admixtools::count_snps(f2))

fit <- admixtools::qpadm(f2, left = left, right = right, target = target, verbose = FALSE)

w <- as.data.frame(fit$weights)[, c("left", "weight", "se")]
w$weight <- round(w$weight, 4)
w$se     <- round(w$se, 4)
p <- fit$rankdrop$p[fit$rankdrop$f4rank == length(left) - 1][1]

cat("\n")
cat(sprintf("target : %s\n", target))
cat(sprintf("SNPs   : %s\n", format(nsnps, big.mark = ",")))
print(w, row.names = FALSE)
cat(sprintf("\nmodel p-value : %.4g   %s\n", p,
            if (is.na(p)) "" else if (p < 0.01) "(rejected)"
            else if (p < 0.05) "(borderline)" else "(not rejected)"))
if (nsnps < 1e5)
  cat("note: under 100,000 SNPs -- wide error bars; treat weights as indicative.\n")
