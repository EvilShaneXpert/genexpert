#!/usr/bin/env Rscript
#
# Drives the API handlers against real admixtools on a dataset with a known
# answer. Needs no web server and no AADR download.
#
#   Rscript backend/tools/make_synthetic.R <dir>          # builds <dir>/syn.{geno,snp,ind}
#   Rscript pipeline/precompute_f2.R --pref <dir>/syn --out <dir>/f2cache --overwrite
#   Rscript backend/test_handlers.R --f2 <dir>/f2cache [--db <dir>/syn.db]
#
# The planted truth: target X = 0.30 * A + 0.70 * B.
# Each check below exists because a plausible-looking version of it was wrong
# the first time this was run: a mislabelled statistic, a no-op flag, a server
# that never started.

here <- dirname(normalizePath(sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE)[1])))
source(file.path(here, "handlers.R"))

pass <- 0L
failed <- FALSE
ok <- function(name, expr) {
  r <- tryCatch({ force(expr); NULL }, error = function(e) conditionMessage(e))
  if (is.null(r)) { pass <<- pass + 1L; cat("  ok   ", name, "\n", sep = "") }
  else { failed <<- TRUE; cat("  FAIL ", name, "\n       ", r, "\n", sep = "") }
}
expect <- function(cond, msg = "expectation failed") if (!isTRUE(cond)) stop(msg, call. = FALSE)

res_new <- function() { e <- new.env(); e$status <- 200L; e$headers <- list(); e$setHeader <- function(k, v) e$headers[[k]] <- v; e }
req_of <- function(...) list(postBody = jsonlite::toJSON(list(...), auto_unbox = TRUE))

cat("\nProvenance and discovery\n")

ok("the cache's own metadata is read, not assumed", {
  p <- provenance()
  expect(!is.null(p$cache_id), "no cache_id")
  expect(identical(p$maxmiss, 0) || p$maxmiss == 0, "maxmiss not read")
  expect(isTRUE(p$adjust_pseudohaploid), "pseudohaploid adjustment not recorded")
})

ok("health reports the populations and SNP count", {
  h <- h_health()
  expect(h$populations == 7, paste("populations:", h$populations))
  expect(h$n_snps > 10000, paste("n_snps:", h$n_snps))  # a transversions-only cache has about half
})

cat("\nqpAdm against a planted answer\n")

ok("recovers 30% / 70% within three standard errors", {
  r <- res_new()
  out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2", "D1", "D2")), r)
  expect(is.null(out$error), out$error)
  w <- out$weights
  wa <- w$weight[w$left == "A"]; wb <- w$weight[w$left == "B"]
  sea <- w$se[w$left == "A"]
  cat(sprintf("       -> A %.3f +/- %.3f   B %.3f +/- %.3f   p = %.3f   %s SNPs\n",
              wa, sea, wb, w$se[w$left == "B"], out$p_value, format(out$n_snps, big.mark = ",")))
  expect(abs(wa - 0.30) < 3 * sea, sprintf("A weight %.3f is not 0.30", wa))
  expect(abs(wb - 0.70) < 3 * sea, sprintf("B weight %.3f is not 0.70", wb))
})

ok("every weight carries a standard error, and the answer a SNP count and p-value", {
  out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2", "D1", "D2")), res_new())
  expect(all(is.finite(out$weights$se)), "a weight has no SE")
  expect(is.finite(out$n_snps), "no SNP count")
  expect(is.finite(out$p_value), "no p-value")
  expect(isTRUE(out$feasible) && isTRUE(out$passes), "a correct model should pass")
})

ok("the full-model p-value is the right row of rankdrop", {
  out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2", "D1", "D2")), res_new())
  rd <- out$rankdrop
  expect(rd$p[rd$f4rank == 1] == out$p_value, "p_value is not the rank-1 row")
  expect(out$p_value > 0.05, "planted model should not be rejected")
})

ok("a wrong model is rejected, not rubber-stamped", {
  # O1 is a deep outgroup, not a source: it cannot explain X.
  out <- h_qpadm(req_of(target = "X", left = c("A", "O1"), right = c("O2", "D1", "D2")), res_new())
  expect(is.null(out$error), out$error)
  cat(sprintf("       -> p = %.3g  feasible = %s  passes = %s\n", out$p_value, out$feasible, out$passes))
  expect(!isTRUE(out$passes), "a bad model passed")
  expect(length(out$warnings) > 0, "a bad model carried no warning")
})

cat("\nInput validation\n")

ok("needs more right populations than left, and says so", {
  r <- res_new()
  out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2")), r)
  expect(r$status == 400L, paste("status", r$status))
  expect(grepl("more right than left", out$error), out$error)
})

ok("a target cannot be its own source", {
  r <- res_new()
  out <- h_qpadm(req_of(target = "X", left = c("X", "B"), right = c("O1", "O2", "D1")), r)
  expect(r$status == 400L && grepl("target", out$error), out$error)
})

ok("a population cannot be both left and right", {
  r <- res_new()
  out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("A", "O1", "O2")), r)
  expect(r$status == 400L && grepl("both left and right", out$error), out$error)
})

ok("a population missing from the cache is a 400 naming it", {
  r <- res_new()
  out <- h_qpadm(req_of(target = "X", left = c("A", "Atlantis"), right = c("O1", "O2", "D1")), r)
  expect(r$status == 400L && grepl("Atlantis", out$error), out$error)
})

ok("a malformed body is a 400, not a crash", {
  r <- res_new()
  out <- h_qpadm(list(postBody = "not json"), r)
  expect(r$status == 400L, paste("status", r$status))
})

cat("\nFST, which was mislabelled\n")

ok("/f2-matrix returns FST, not f2", {
  out <- h_f2_matrix(req_of(pops = c("A", "B", "X")), res_new())
  expect(is.null(out$error), out$error)
  expect(identical(out$statistic, "fst"), "not labelled fst")
  ab <- out$pairs$est[out$pairs$pop1 == "A" & out$pairs$pop2 == "B"]
  cat(sprintf("       -> A-B returned %.4f   (f2 would be about 0.026; true FST about 0.087)\n", ab))
  # Plain f2 for this pair is 0.0264. FST is 0.0867. The bug returned the former.
  expect(ab > 0.06 && ab < 0.11, sprintf("A-B = %.4f looks like f2, not FST", ab))
})

ok("FST pairs each carry a standard error", {
  out <- h_f2_matrix(req_of(pops = c("A", "B", "X")), res_new())
  expect(all(is.finite(out$pairs$se)), "a pair has no SE")
})

ok("refuses a request for too many pairs", {
  r <- res_new()
  pops <- paste0("P", seq_len(130))
  out <- h_f2_matrix(req_of(pops = pops), r)
  expect(r$status == 400L, paste("status", r$status, out$error))
})

cat("\nOutgroup f3 and f4\n")

ok("outgroup f3 ranks the sister population first", {
  out <- h_outgroup_f3(req_of(outgroup = "O1", target = "A", others = c("D1", "B", "D2")), res_new())
  expect(is.null(out$error), out$error)
  top <- out$results$pop3[1]
  cat(sprintf("       -> closest to A: %s (D1 is its planted sister)\n", top))
  expect(identical(top, "D1"), paste("top is", top))
  expect(all(is.finite(out$results$se)), "an f3 row has no SE")
})

ok("f4 detects the planted gene flow at |Z| >= 3", {
  # X is 30% A: f4(A, D1; X, O1) tests X sharing more with A's side than D1.
  out <- h_f4(req_of(w = "A", x = "B", y = "X", z = "O1"), res_new())
  expect(is.null(out$error), out$error)
  expect(isTRUE(out$significant), "planted admixture not flagged significant")
  expect(abs(out$result$z[1]) >= 3, paste("Z =", out$result$z[1]))
})

ok("f4 is not significant for a clean tree", {
  # A and D1 share L1; B and D2 share L2: f4(A, D1; B, D2) should be near zero.
  out <- h_f4(req_of(w = "A", x = "D1", y = "B", z = "D2"), res_new())
  cat(sprintf("       -> Z = %.2f\n", out$result$z[1]))
  expect(!isTRUE(out$significant), paste("tree flagged significant, Z =", out$result$z[1]))
})

ok("afprod changes the estimate and says it did", {
  plain <- h_f4(req_of(w = "A", x = "B", y = "X", z = "O1"), res_new())
  ap <- h_f4(req_of(w = "A", x = "B", y = "X", z = "O1", afprod = TRUE), res_new())
  expect(isTRUE(ap$afprod) && !isTRUE(plain$afprod), "afprod flag not echoed")
  cat(sprintf("       -> plain %.5f   afprod %.5f\n", plain$result$est[1], ap$result$est[1]))
  # The bug: passing afprod to f4() on ordinary blocks changed nothing at all.
  expect(abs(plain$result$est[1] - ap$result$est[1]) > 1e-6, "afprod made no difference")
})

cat("\nOn the wire\n")

# What the client actually receives: serialise the way plumber does, parse it
# back, and check the types the TypeScript side depends on.
wire <- function(x) jsonlite::fromJSON(jsonlite::toJSON(x, auto_unbox = TRUE, na = "null", digits = NA),
                                       simplifyVector = FALSE)

ok("a single source still serialises as an array", {
  # One left population is the case auto_unbox flattens to a bare string.
  w <- wire(h_qpadm(req_of(target = "X", left = "B", right = c("O1", "O2", "D1")), res_new()))
  expect(is.list(w$left) && length(w$left) == 1, "left became a bare string")
  expect(is.list(w$right), "right is not an array")
})

ok("a single warning serialises as an array", {
  w <- wire(list(warnings = arr("only one")))
  expect(is.list(w$warnings) && length(w$warnings) == 1, "one warning was flattened")
  expect(is.list(wire(list(warnings = arr(character(0))))$warnings), "no warnings is not an empty array")
})

ok("numbers arrive as numbers and weights as objects", {
  w <- wire(h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2", "D1", "D2")), res_new()))
  expect(is.numeric(w$n_snps) && is.numeric(w$p_value), "n_snps or p_value is not a number")
  expect(is.list(w$weights) && is.list(w$weights[[1]]), "weights are not an array of objects")
  expect(all(c("left", "weight", "se") %in% names(w$weights[[1]])), "a weight lacks left/weight/se")
  expect(is.logical(w$feasible) && is.logical(w$passes), "verdict flags are not booleans")
})

cat("\nReproducible script\n")

ok("the exported script is valid R and uses the cache's own settings", {
  s <- h_export(target = "X", left = "A,B", right = "O1,O2,D1,D2", pref = "C:/data/syn")
  parse(text = s)  # throws if it is not syntactically valid R
  expect(grepl("blgsize = 0.05", s), "blgsize not taken from the cache")
  expect(grepl("maxmiss = 0", s), "maxmiss not taken from the cache")
  expect(grepl("cache       : sha256:", s), "cache id missing")
  expect(grepl('left   <- c\\("A", "B"\\)', s), "left set wrong")
})

ok("a quote in a population name cannot break the exported script", {
  s <- h_export(target = 'Ust"Ishim', left = "A", right = "O1,O2", pref = "p")
  parse(text = s)
  expect(grepl('Ust\\\\"Ishim', s), "quote not escaped")
})

ok("export refuses to guess when a parameter is missing", {
  expect(grepl("^# error", h_export(target = "X")), "should say what is missing")
})

if (!is.null(META)) {
  cat("\nSample metadata (from the ingest database)\n")

  ok("populations are merged with their AADR metadata", {
    p <- h_populations()
    expect(all(c("n_samples", "mean_snps") %in% names(p)), "metadata columns missing")
    expect(p$n_samples[p$id == "A"] == 12, "sample count wrong")
  })

  ok("mixing UDG-minus with treated libraries warns, but only if transitions are in", {
    out <- h_qpadm(req_of(target = "X", left = c("A", "B"), right = c("O1", "O2", "D1", "D2")), res_new())
    damaged <- any(grepl("UDG-minus", out$warnings))
    if (isFALSE(CACHE$transitions)) {
      # Damage inflates transitions; a transversions-only cache is already safe.
      expect(!damaged, "warned about damage on a transversions-only cache")
    } else {
      expect(damaged, "no damage warning")
    }
    expect(any(grepl("single- and double-stranded", out$warnings)), "no library warning")
  })

  ok("a model among treated libraries only does not warn about damage", {
    out <- h_qpadm(req_of(target = "D1", left = c("B", "D2"), right = c("O1", "O2", "X")), res_new())
    expect(!any(grepl("UDG-minus", out$warnings)), "false damage warning")
  })
}

cat("\n", pass, " checks passed\n", sep = "")
quit(status = if (failed) 1L else 0L)
