#!/usr/bin/env Rscript
#
# Cache blocked f2-statistics so the API can answer models in well under a
# second instead of re-reading the genotype matrix every time.
#
#   Rscript pipeline/precompute_f2.R --pref /data/v62_1240K --out f2cache
#   Rscript pipeline/precompute_f2.R --pref /data/v62 --out f2cache --db genexpert.db --min-snps 30000
#   Rscript pipeline/precompute_f2.R --check
#
# Verified against admixtools 2.0.10 on a synthetic EIGENSTRAT dataset with a
# planted answer (backend/tools/make_synthetic.R); not yet run on a real AADR
# release. --check confirms the function signatures this script and the API
# rely on, before any data is touched.

suppressWarnings(suppressMessages({
  ok_admixtools <- requireNamespace("admixtools", quietly = TRUE)
  ok_dplyr      <- requireNamespace("dplyr", quietly = TRUE)
}))

die <- function(...) {
  cat("error: ", paste0(..., collapse = ""), "\n", sep = "", file = stderr())
  quit(status = 1)
}

# ---------------------------------------------------------------- arguments

parse_args <- function(argv) {
  out <- list(
    pref = NULL, out = "f2cache", db = NULL, pops = NULL,
    blgsize = 0.05, maxmiss = 0, minsnps = 10000,
    auto_only = TRUE, adjust_pseudohaploid = TRUE,
    transitions = TRUE, overwrite = FALSE, check = FALSE
  )
  i <- 1
  while (i <= length(argv)) {
    a <- argv[[i]]
    val <- function() {
      if (i + 1 > length(argv)) die(a, " needs a value")
      argv[[i + 1]]
    }
    switch(
      a,
      "--pref"        = { out$pref <- val(); i <- i + 1 },
      "--out"         = { out$out <- val(); i <- i + 1 },
      "--db"          = { out$db <- val(); i <- i + 1 },
      "--pops"        = { out$pops <- val(); i <- i + 1 },
      "--blgsize"     = { out$blgsize <- as.numeric(val()); i <- i + 1 },
      "--maxmiss"     = { out$maxmiss <- as.numeric(val()); i <- i + 1 },
      "--min-snps"    = { out$minsnps <- as.integer(val()); i <- i + 1 },
      "--no-transitions" = { out$transitions <- FALSE },
      "--all-chroms"  = { out$auto_only <- FALSE },
      "--no-pseudohaploid-adjust" = { out$adjust_pseudohaploid <- FALSE },
      "--overwrite"   = { out$overwrite <- TRUE },
      "--check"       = { out$check <- TRUE },
      "--help"        = { cat(readLines(sub("--file=", "", grep("--file=", commandArgs(), value = TRUE)))[2:16], sep = "\n"); quit(status = 0) },
      die("unknown argument: ", a)
    )
    i <- i + 1
  }
  out
}

# ------------------------------------------------------------------- checks

preflight <- function() {
  if (!ok_admixtools) {
    die("the 'admixtools' package is not installed.\n",
        "  install.packages('devtools')\n",
        "  devtools::install_github('uqrmaie1/admixtools')")
  }
  needed <- c("extract_f2", "f2_from_precomp", "qpadm", "qp3pop", "f4", "count_snps")
  missing <- needed[!vapply(needed, function(f) exists(f, where = asNamespace("admixtools")), logical(1))]
  if (length(missing)) {
    die("this admixtools build does not export: ", paste(missing, collapse = ", "),
        "\n  the API has changed; update this script before running it.")
  }
  # The arguments this script passes must actually exist, or extract_f2 will
  # silently ignore a misspelled one and cache the wrong thing.
  formals_f2 <- names(formals(admixtools::extract_f2))
  want <- c("pref", "outdir", "pops", "blgsize", "maxmiss", "auto_only", "adjust_pseudohaploid")
  gone <- want[!want %in% formals_f2]
  if (length(gone)) {
    die("extract_f2() has no argument(s): ", paste(gone, collapse = ", "),
        "\n  found: ", paste(formals_f2, collapse = ", "))
  }
  # The API calls these too; a renamed argument there would only surface on the
  # first request, so check them now.
  need_args <- list(
    qpadm = c("data", "left", "right", "target"),
    qp3pop = c("data", "pop1", "pop2", "pop3"),
    f4 = c("data", "pop1", "pop2", "pop3", "pop4"),
    fst = c("data", "pop1"),
    f2_from_precomp = c("dir", "pops", "fst", "afprod")
  )
  for (fn in names(need_args)) {
    have <- names(formals(get(fn, envir = asNamespace("admixtools"))))
    gone <- need_args[[fn]][!need_args[[fn]] %in% have]
    if (length(gone)) {
      die(fn, "() has no argument(s): ", paste(gone, collapse = ", "),
          "\n  found: ", paste(have, collapse = ", "))
    }
  }
  invisible(TRUE)
}

# Groups worth extracting: enough SNPs to be usable, and actually genotyped.
pops_from_db <- function(db, min_snps) {
  if (!requireNamespace("RSQLite", quietly = TRUE)) {
    die("--db needs the RSQLite package: install.packages('RSQLite')")
  }
  if (!file.exists(db)) die("database not found: ", db)
  con <- DBI::dbConnect(RSQLite::SQLite(), db)
  on.exit(DBI::dbDisconnect(con), add = TRUE)
  res <- DBI::dbGetQuery(con, sprintf("
    SELECT group_id, COUNT(*) AS n, CAST(AVG(snps_autosomal) AS INTEGER) AS mean_snps
    FROM samples
    WHERE in_ind_file = 1
      AND snps_autosomal >= %d
      AND (assessment IS NULL OR assessment NOT LIKE '%%QUESTIONABLE_CRITICAL%%')
    GROUP BY group_id
    ORDER BY n DESC", as.integer(min_snps)))
  if (!nrow(res)) die("no groups in ", db, " pass min-snps=", min_snps)
  res$group_id
}

# ---------------------------------------------------------------------- run

args <- parse_args(commandArgs(trailingOnly = TRUE))

if (args$check) {
  preflight()
  cat("admixtools", as.character(utils::packageVersion("admixtools")), "present; extract_f2(),\n")
  cat("f2_from_precomp(), qpadm(), qp3pop(), f4() and fst() all have the arguments\n")
  cat("this pipeline and the API use. Safe to run against data.\n")
  quit(status = 0)
}

preflight()
if (is.null(args$pref)) die("--pref is required (the EIGENSTRAT prefix, without .geno/.snp/.ind)")

for (ext in c(".geno", ".snp", ".ind")) {
  f <- paste0(args$pref, ext)
  if (!file.exists(f)) die("missing genotype file: ", f)
}

pops <- NULL
if (!is.null(args$pops)) {
  pops <- if (file.exists(args$pops)) trimws(readLines(args$pops)) else strsplit(args$pops, ",")[[1]]
  pops <- unique(pops[nzchar(pops)])
} else if (!is.null(args$db)) {
  pops <- pops_from_db(args$db, args$minsnps)
}
if (!is.null(pops) && length(pops) < 2) die("need at least two populations, got ", length(pops))

if (dir.exists(args$out) && !args$overwrite) {
  die("output directory already exists: ", args$out, "\n  pass --overwrite to replace it")
}
dir.create(args$out, showWarnings = FALSE, recursive = TRUE)

cat("extracting f2 blocks\n")
cat("  prefix      ", args$pref, "\n")
cat("  populations ", if (is.null(pops)) "all in .ind" else length(pops), "\n")
cat("  blgsize     ", args$blgsize, " Morgan\n")
cat("  maxmiss     ", args$maxmiss, "\n")
cat("  autosomes   ", args$auto_only, "\n")
cat("  pseudohaploid adjustment ", args$adjust_pseudohaploid, "\n")
if (!args$transitions) cat("  transversions only (damage-safe)\n")

started <- Sys.time()

extract_args <- list(
  pref = args$pref,
  outdir = args$out,
  blgsize = args$blgsize,
  maxmiss = args$maxmiss,
  auto_only = args$auto_only,
  adjust_pseudohaploid = args$adjust_pseudohaploid,
  verbose = TRUE
)
if (!is.null(pops)) extract_args$pops <- pops
# Only pass transitions when turning it off: older builds lack the argument,
# and passing a default we do not need would break them for no reason.
if (!args$transitions) {
  if (!"transitions" %in% names(formals(admixtools::extract_f2))) {
    die("this admixtools build has no 'transitions' argument, so --no-transitions cannot work")
  }
  extract_args$transitions <- FALSE
}

result <- tryCatch(
  do.call(admixtools::extract_f2, extract_args),
  error = function(e) die("extract_f2 failed: ", conditionMessage(e))
)

elapsed <- round(as.numeric(difftime(Sys.time(), started, units = "mins")), 1)

# Read it straight back: a cache that cannot be loaded is worse than none,
# and the failure should surface here rather than on the first API call.
# Two populations are enough to prove the cache loads. Reading them all back
# would hold the full array in memory, which for a real AADR extraction is
# gigabytes and would be the likeliest thing here to fall over.
cached <- setdiff(list.dirs(args$out, recursive = FALSE, full.names = FALSE), "")
f2 <- tryCatch(
  admixtools::f2_from_precomp(args$out, pops = head(cached, 2), verbose = FALSE),
  error = function(e) die("wrote the cache but could not read it back: ", conditionMessage(e))
)

n_pops <- length(cached)
snps <- tryCatch(as.numeric(admixtools::count_snps(f2)), error = function(e) NA_real_)

cat("\ndone in ", elapsed, " min\n", sep = "")
cat("  populations cached ", n_pops, "\n")
if (!is.na(snps)) {
  # One number for the whole cache, not per pair. With maxmiss = 0 it is the
  # SNPs present in EVERY cached population, so extracting more populations can
  # only shrink it.
  cat("  SNPs retained      ", format(snps, big.mark = ","), "\n", sep = "")
  if (snps < 100000) {
    cat("  WARNING: under 100,000 SNPs retained. Models from this cache will be flagged\n")
    cat("           as indicative only. Fewer populations, or --maxmiss above 0, keeps more.\n")
  }
}
cat("\nstart the API with:  Rscript backend/api.R --f2 ", args$out,
    if (!is.null(args$db)) paste0(" --db ", args$db) else "", "\n", sep = "")
