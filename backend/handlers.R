# Statistics handlers for the local API: no HTTP in here.
#
# Split from api.R so the logic can be tested against real admixtools without a
# web server. Each h_* function takes the parsed request and returns a list that
# the transport serialises. backend/test_handlers.R drives them directly.
#
# The API itself (api.R) binds to 127.0.0.1 only. There is no authentication, so it must not be
# exposed on a network interface: anything that can reach the port can run
# population models and read the sample database.
#
# Verified against admixtools 2.0.10 on a synthetic dataset with a planted
# answer (see backend/README.md). Not yet run against a real AADR release.
#
# What changed once it was actually run, so the reasons survive:
#   * /f2-matrix returned plain f2 while labelled FST (0.026 against a true
#     0.087). It now reads the FST blocks.
#   * f4(afprod = TRUE) on ordinary blocks silently changes nothing. afprod
#     lives in its own block set, which /f4 now loads when asked.
#   * Blocks are read per request for just the populations involved, instead of
#     loading the whole array at startup: a real cache is too big for that.
#   * The first version used annotation comments and never started as a script.
#
# Guardrails are enforced here, not in the UI. A client cannot ask for a weight
# without its standard error, because the server never returns one: every
# estimate carries its SE, the SNP count behind it, and a p-value, plus an
# explicit list of reasons the model should not be trusted.

for (p in c("admixtools", "jsonlite")) {
  if (!suppressWarnings(requireNamespace(p, quietly = TRUE))) {
    cat("error: missing R package '", p, "'\n  install.packages('", p, "')\n",
        sep = "", file = stderr())
    quit(status = 1)
  }
}

die <- function(...) {
  cat("error: ", ..., "\n", sep = "", file = stderr())
  quit(status = 1)
}

ARGS <- local({
  a <- commandArgs(trailingOnly = TRUE)
  out <- list(f2 = "f2cache", db = NULL, port = 8787L)
  i <- 1
  while (i <= length(a)) {
    if (i == length(a) && a[[i]] %in% c("--f2", "--db", "--port")) die(a[[i]], " needs a value")
    switch(a[[i]],
      "--f2"   = { out$f2 <- a[[i + 1]]; i <- i + 1 },
      "--db"   = { out$db <- a[[i + 1]]; i <- i + 1 },
      "--port" = { out$port <- as.integer(a[[i + 1]]); i <- i + 1 },
      die("unknown argument ", a[[i]])
    )
    i <- i + 1
  }
  out
})

if (!dir.exists(ARGS$f2)) {
  die("f2 cache not found: ", ARGS$f2, "\n  run pipeline/precompute_f2.R first")
}

# admixtools writes cache_metadata.json beside the blocks: the exact settings
# the extraction used. Reading it means provenance and the exported script are
# true to the cache, not to defaults this file might guess.
CACHE <- local({
  f <- file.path(ARGS$f2, "cache_metadata.json")
  if (file.exists(f)) jsonlite::fromJSON(f) else list()
})

POPS <- if (!is.null(CACHE$pops)) {
  as.character(CACHE$pops)
} else {
  setdiff(list.dirs(ARGS$f2, recursive = FALSE, full.names = FALSE), "")
}
if (!length(POPS)) die("no populations found in ", ARGS$f2)

# A load that fails here beats a first request that fails.
invisible(tryCatch(
  admixtools::f2_from_precomp(ARGS$f2, pops = POPS[seq_len(min(2, length(POPS)))],
                              verbose = FALSE),
  error = function(e) die("could not read the f2 cache: ", conditionMessage(e))
))
cat("f2 cache ", ARGS$f2, ": ", length(POPS), " populations",
    if (!is.null(CACHE$n_snps)) paste0(", ", format(CACHE$n_snps, big.mark = ","), " SNPs") else "",
    "\n", sep = "")

META <- NULL
if (!is.null(ARGS$db)) {
  if (!requireNamespace("RSQLite", quietly = TRUE)) die("--db needs RSQLite: install.packages('RSQLite')")
  if (!file.exists(ARGS$db)) die("database not found: ", ARGS$db)
  con <- DBI::dbConnect(RSQLite::SQLite(), ARGS$db)
  META <- DBI::dbGetQuery(con, "
    SELECT group_id,
           COUNT(*)                         AS n_samples,
           CAST(AVG(snps_autosomal) AS INT) AS mean_snps,
           MIN(ybp)                         AS ybp_min,
           MAX(ybp)                         AS ybp_max,
           AVG(lat)                         AS lat,
           AVG(lon)                         AS lon,
           MAX(political_entity)            AS political_entity,
           MAX(publication)                 AS publication,
           SUM(CASE WHEN damage = 'Minus' THEN 1 ELSE 0 END) AS n_damage_minus,
           SUM(CASE WHEN damage IN ('Half','Plus') THEN 1 ELSE 0 END) AS n_damage_treated,
           SUM(CASE WHEN library_type = 'SS' THEN 1 ELSE 0 END) AS n_single_stranded,
           SUM(CASE WHEN library_type = 'DS' THEN 1 ELSE 0 END) AS n_double_stranded
    FROM samples WHERE in_ind_file = 1 GROUP BY group_id")
  DBI::dbDisconnect(con)
  cat("metadata for ", nrow(META), " groups\n", sep = "")
}

AADR_VERSION <- if (!is.null(ARGS$db)) basename(ARGS$db) else "unknown"
ADMIXTOOLS_VERSION <- as.character(utils::packageVersion("admixtools"))
SNP_FLOOR <- 100000

# ----------------------------------------------------------------- helpers

# Read just the blocks a request needs. `kind` picks which stored statistic.
blocks <- function(pops, kind = c("f2", "fst", "afprod")) {
  kind <- match.arg(kind)
  admixtools::f2_from_precomp(
    ARGS$f2, pops = unique(pops),
    fst = kind == "fst", afprod = kind == "afprod", verbose = FALSE
  )
}

# Every handler answers through this so an R error becomes a JSON message and
# an HTTP status rather than a dropped connection.
guard <- function(res, expr) {
  tryCatch(expr, error = function(e) {
    res$status <- if (inherits(e, "user_error")) 400L else 500L
    list(error = conditionMessage(e))
  })
}

# plumber serialises with auto_unbox, which turns a length-one vector into a
# bare string: one warning would arrive as "..." rather than ["..."], and the
# client's .map over it would throw. I() keeps it an array whatever its length.
arr <- function(x) I(as.character(x))

user_error <- function(...) {
  stop(structure(class = c("user_error", "error", "condition"),
                 list(message = paste0(...), call = NULL)))
}

body_of <- function(req) {
  b <- tryCatch(jsonlite::fromJSON(req$postBody), error = function(e) NULL)
  if (is.null(b)) user_error("send a JSON body")
  b
}

need_pops <- function(...) {
  given <- unlist(list(...))
  given <- given[nzchar(given)]
  if (!length(given)) user_error("no populations given")
  bad <- setdiff(given, POPS)
  if (length(bad)) {
    user_error("not in the f2 cache: ", paste(bad, collapse = ", "),
               ". Re-run precompute_f2.R including them.")
  }
  unique(given)
}

# Reasons not to trust a result, in words. Every model answer carries these so
# the UI cannot present a number without the context needed to judge it.
warnings_for <- function(pops, nsnps = NA_real_, p = NA_real_, weights = NULL) {
  w <- character(0)
  if (!is.na(nsnps) && nsnps < SNP_FLOOR) {
    w <- c(w, sprintf("Only %s overlapping SNPs (below the %s floor): indicative only.",
                      format(round(nsnps), big.mark = ","), format(SNP_FLOOR, big.mark = ",")))
  }
  if (!is.na(p) && p < 0.01) {
    w <- c(w, sprintf("Model rejected (p = %.3g < 0.01): these sources cannot explain the target.", p))
  } else if (!is.na(p) && p < 0.05) {
    w <- c(w, sprintf("Borderline fit (p = %.3g): not rejected, but weak support.", p))
  }
  if (!is.null(weights) && any(weights < 0, na.rm = TRUE)) {
    w <- c(w, "Negative weight: infeasible as a mixture, whatever the p-value says.")
  }
  if (isFALSE(CACHE$adjust_pseudohaploid)) {
    w <- c(w, paste("Cache built without the pseudohaploid adjustment: mixing pseudohaploid",
                    "ancient captures with diploid genomes biases f2 upward."))
  }
  if (!is.null(META)) {
    m <- META[META$group_id %in% pops, , drop = FALSE]
    # Damage matters at transitions only; a transversions-only cache is safe.
    if (!isFALSE(CACHE$transitions) && nrow(m) > 1 &&
        any(m$n_damage_minus > 0, na.rm = TRUE) && any(m$n_damage_treated > 0, na.rm = TRUE)) {
      w <- c(w, paste("Mixes UDG-minus (damage-retained) with UDG-treated libraries. Damage",
                      "inflates transitions, so rebuild the cache with --no-transitions to check."))
    }
    # Library chemistry is a separate concern from damage, so it warns either way.
    if (nrow(m) > 1 && any(m$n_single_stranded > 0, na.rm = TRUE) &&
        any(m$n_double_stranded > 0, na.rm = TRUE)) {
      w <- c(w, "Mixes single- and double-stranded libraries.")
    }
  }
  w
}

provenance <- function() {
  list(
    aadr = AADR_VERSION,
    admixtools = ADMIXTOOLS_VERSION,
    cache_id = CACHE$cache_id,
    blgsize = CACHE$blgsize,
    maxmiss = CACHE$maxmiss,
    transitions = CACHE$transitions,
    adjust_pseudohaploid = CACHE$adjust_pseudohaploid
  )
}

# SNPs retained when the cache was built. Note what that is: with maxmiss = 0 it
# is the intersection across EVERY cached population, so a large extraction
# leaves fewer SNPs than a model over just three of them would have had.
snp_count <- function(b) {
  tryCatch(as.numeric(admixtools::count_snps(b)), error = function(e) NA_real_)
}

# --------------------------------------------------------------- handlers

h_health <- function() {
  list(
    ok = TRUE,
    populations = length(POPS),
    aadr = AADR_VERSION,
    admixtools = ADMIXTOOLS_VERSION,
    snp_floor = SNP_FLOOR,
    cache = provenance(),
    n_snps = CACHE$n_snps
  )
}

h_populations <- function() {
  out <- data.frame(id = POPS, stringsAsFactors = FALSE)
  if (!is.null(META)) out <- merge(out, META, by.x = "id", by.y = "group_id", all.x = TRUE)
  out[order(out$id), , drop = FALSE]
}

h_f2_matrix <- function(req, res) guard(res, {
  b <- body_of(req)
  pops <- need_pops(b$pops)
  if (length(pops) < 2) user_error("need at least two populations")
  if (length(pops) > 120) {
    user_error(sprintf("%d populations is %d pairs; ask for 120 or fewer.",
                       length(pops), choose(length(pops), 2)))
  }
  pairs <- admixtools::fst(blocks(pops, "fst"), pops, verbose = FALSE)
  list(
    statistic = "fst",
    pops = arr(pops),
    pairs = pairs,
    provenance = provenance(),
    note = "Blocked-jackknife FST from the cached FST blocks. Each pair carries its SE."
  )
})

h_outgroup_f3 <- function(req, res) guard(res, {
  b <- body_of(req)
  if (is.null(b$outgroup) || is.null(b$target)) user_error("send outgroup and target")
  others <- if (is.null(b$others)) setdiff(POPS, c(b$outgroup, b$target)) else b$others
  others <- setdiff(others, c(b$outgroup, b$target))
  if (!length(others)) user_error("no comparison populations given")
  if (length(others) > 300) user_error("ask for 300 comparison populations or fewer")
  pops <- need_pops(b$outgroup, b$target, others)
  out <- admixtools::qp3pop(blocks(pops), pop1 = b$outgroup, pop2 = b$target,
                            pop3 = others, verbose = FALSE)
  out <- out[order(-out$est), , drop = FALSE]
  list(
    statistic = "outgroup_f3",
    outgroup = b$outgroup,
    target = b$target,
    results = out,
    n_snps = snp_count(blocks(pops)),
    provenance = provenance(),
    note = paste("Higher f3 means more drift shared with the target since both split from",
                 "the outgroup. The ranking is meaningful; the absolute value is not",
                 "comparable across different outgroups.")
  )
})

h_f4 <- function(req, res) guard(res, {
  b <- body_of(req)
  if (!all(c("w", "x", "y", "z") %in% names(b))) user_error("send w, x, y and z")
  pops <- need_pops(b$w, b$x, b$y, b$z)
  afprod <- isTRUE(b$afprod)
  dat <- blocks(pops, if (afprod) "afprod" else "f2")
  out <- admixtools::f4(dat, b$w, b$x, b$y, b$z, verbose = FALSE)
  z <- out$z[1]
  list(
    statistic = "f4",
    quadruple = list(w = b$w, x = b$x, y = b$y, z = b$z),
    result = out,
    # Said back to the client because it changes the estimate, not just the
    # error bars: afprod blocks use the product of allele frequencies, which is
    # unbiased when populations differ in missingness.
    afprod = afprod,
    significant = !is.na(z) && abs(z) >= 3,
    interpretation = if (is.na(z)) "no Z-score returned"
      else if (abs(z) < 3) "Consistent with a tree; no gene flow detected at |Z| >= 3."
      else if (z > 0) "Excess allele sharing between W and Y, or X and Z."
      else "Excess allele sharing between W and Z, or X and Y.",
    n_snps = snp_count(dat),
    provenance = provenance(),
    warnings = arr(warnings_for(pops, nsnps = snp_count(dat)))
  )
})

h_qpadm <- function(req, res) guard(res, {
  b <- body_of(req)
  if (is.null(b$target) || is.null(b$left) || is.null(b$right)) user_error("send target, left and right")
  if (length(b$left) >= length(b$right)) {
    user_error(sprintf("qpAdm needs more right than left populations; got %d left and %d right.",
                       length(b$left), length(b$right)))
  }
  if (b$target %in% c(b$left, b$right)) user_error("the target cannot also be a left or right population")
  both <- intersect(b$left, b$right)
  if (length(both)) user_error("a population cannot be both left and right: ", paste(both, collapse = ", "))
  pops <- need_pops(b$target, b$left, b$right)

  dat <- blocks(pops)
  fit <- admixtools::qpadm(dat, left = b$left, right = b$right, target = b$target, verbose = FALSE)

  nsnps <- snp_count(dat)
  # The p-value for the full model is the row whose rank is one less than the
  # number of sources; the rest are nested simplifications of it.
  rd <- fit$rankdrop
  full <- rd[rd$f4rank == length(b$left) - 1, , drop = FALSE]
  p <- if (nrow(full)) full$p[1] else NA_real_
  w <- fit$weights$weight

  list(
    statistic = "qpadm",
    target = b$target,
    left = arr(b$left),
    right = arr(b$right),
    weights = fit$weights,
    rankdrop = rd,
    popdrop = fit$popdrop,
    n_snps = nsnps,
    p_value = p,
    feasible = all(w >= 0, na.rm = TRUE),
    passes = !is.na(p) && p >= 0.05 && all(w >= 0, na.rm = TRUE),
    warnings = arr(warnings_for(pops, nsnps = nsnps, p = p, weights = w)),
    provenance = provenance()
  )
})

h_export <- function(target = "", left = "", right = "", pref = "PREFIX") {
  if (!nzchar(target) || !nzchar(left) || !nzchar(right)) {
    return("# error: pass target, left and right as query parameters\n")
  }
  vec <- function(s) {
    parts <- trimws(strsplit(s, ",")[[1]])
    parts <- parts[nzchar(parts)]
    paste0("c(", paste0(vapply(parts, jsonlite::toJSON, "", auto_unbox = TRUE), collapse = ", "), ")")
  }
  # Settings come from the cache itself, so the script reproduces what the API
  # computed rather than what a default happens to be.
  maxmiss <- if (is.null(CACHE$maxmiss)) 0 else CACHE$maxmiss
  blgsize <- if (is.null(CACHE$blgsize)) 0.05 else CACHE$blgsize
  tv <- if (isFALSE(CACHE$transitions)) ",\n                 transitions = FALSE" else ""
  ph <- if (isFALSE(CACHE$adjust_pseudohaploid)) "FALSE" else "TRUE"
  paste0(
    "# Reproduces a GeneXpert qpAdm model.\n",
    "# AADR source : ", AADR_VERSION, "\n",
    "# admixtools  : ", ADMIXTOOLS_VERSION, "\n",
    "# cache       : ", if (is.null(CACHE$cache_id)) "unknown" else CACHE$cache_id, "\n",
    "# generated   : ", format(Sys.time(), "%Y-%m-%d %H:%M:%S %Z"), "\n",
    "#\n# Set `pref` to your EIGENSTRAT prefix before running.\n\n",
    "library(admixtools)\n\n",
    "pref   <- ", jsonlite::toJSON(pref, auto_unbox = TRUE), "\n",
    "target <- ", jsonlite::toJSON(target, auto_unbox = TRUE), "\n",
    "left   <- ", vec(left), "\n",
    "right  <- ", vec(right), "\n\n",
    "extract_f2(pref, outdir = tempdir(),\n",
    "           pops = unique(c(target, left, right)),\n",
    "           blgsize = ", blgsize, ", maxmiss = ", maxmiss, ",\n",
    "           auto_only = TRUE, adjust_pseudohaploid = ", ph, tv, ")\n\n",
    "blocks <- f2_from_precomp(tempdir())\n",
    "fit <- qpadm(blocks, left = left, right = right, target = target)\n\n",
    "# as.data.frame: plain printing, no tibble truncation, no pillar dependency.\n",
    "print(as.data.frame(fit$weights))   # weights with standard errors\n",
    "print(as.data.frame(fit$rankdrop))  # tail p-values for nested models\n",
    "print(as.data.frame(fit$popdrop))   # leave-one-out over the right set\n",
    "cat(\"SNPs used:\", count_snps(blocks), \"\\n\")\n"
  )
}
