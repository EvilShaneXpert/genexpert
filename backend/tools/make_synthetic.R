# Synthetic EIGENSTRAT dataset (plus a matching .anno) with a known admixture
# truth, for exercising the pipeline. Not real data and not part of the app.
#
#   R (root) -> L1 -> A, D1      L1 and L2 split from R
#            -> L2 -> B, D2
#            -> O1, O2           deep outgroups
#   X = 0.3 * A + 0.7 * B   (the answer qpAdm should recover)
set.seed(42)
out <- commandArgs(trailingOnly = TRUE)[1]
dir.create(out, showWarnings = FALSE, recursive = TRUE)

nchr <- 22; per_chr <- 1800; nsnp <- nchr * per_chr
drift <- function(p, F) {            # Balding-Nichols drift
  a <- p * (1 - F) / F; b <- (1 - p) * (1 - F) / F
  rbeta(length(p), a, b)
}
clamp <- function(p) pmin(pmax(p, 1e-4), 1 - 1e-4)

pR  <- rbeta(nsnp, 0.6, 0.6)
pL1 <- clamp(drift(pR, 0.05)); pL2 <- clamp(drift(pR, 0.05))
pA  <- clamp(drift(pL1, 0.04)); pD1 <- clamp(drift(pL1, 0.04))
pB  <- clamp(drift(pL2, 0.04)); pD2 <- clamp(drift(pL2, 0.04))
pO1 <- clamp(drift(pR, 0.18));  pO2 <- clamp(drift(pR, 0.12))
pX  <- clamp(drift(0.3 * pA + 0.7 * pB, 0.01))

freqs <- list(A = pA, B = pB, X = pX, D1 = pD1, D2 = pD2, O1 = pO1, O2 = pO2)
n_per <- 12
inds <- NULL; geno <- NULL
for (nm in names(freqs)) {
  for (i in seq_len(n_per)) {
    inds <- rbind(inds, data.frame(id = sprintf("%s_%02d", nm, i), sex = "U", pop = nm))
    geno <- cbind(geno, rbinom(nsnp, 2, freqs[[nm]]))
  }
}

chr <- rep(seq_len(nchr), each = per_chr)
genpos <- unlist(lapply(seq_len(nchr), function(c) sort(runif(per_chr, 0, 1.5))))
physpos <- unlist(lapply(seq_len(nchr), function(c) sort(sample.int(2e8, per_chr))))
# Drawn last so it cannot disturb the genotype draws above. Half the SNPs are
# transitions (A/G) and half transversions (A/C), so a transversions-only
# extraction has something to keep.
alt <- ifelse(runif(nsnp) < 0.5, "G", "C")
snp <- data.frame(id = sprintf("rs%d", seq_len(nsnp)), chr = chr, gen = genpos,
                  phys = physpos, ref = "A", alt = alt)

write.table(snp, file.path(out, "syn.snp"), quote = FALSE, sep = "\t", row.names = FALSE, col.names = FALSE)
write.table(inds, file.path(out, "syn.ind"), quote = FALSE, sep = "\t", row.names = FALSE, col.names = FALSE)
# EIGENSTRAT genotype is the count of the *reference* allele, one char per ind.
con <- file(file.path(out, "syn.geno"), "w")
writeLines(apply(geno, 1, paste, collapse = ""), con); close(con)
# A v62-style .anno for the same individuals, so the Python ingest and the
# handlers' sample-metadata warnings can be exercised too. Population A has
# UDG-minus single-stranded libraries and B treated double-stranded ones, which
# is precisely the mixture the damage and library warnings exist for.
lib <- list(A = c("minus", "ss"), B = c("plus", "ds"), X = c("half", "ds"),
            D1 = c("plus", "ds"), D2 = c("plus", "ds"), O1 = c("plus", "ds"), O2 = c("plus", "ds"))
anno <- data.frame(
  `Genetic ID` = inds$id, `Master ID` = inds$id, `Group ID` = inds$pop,
  `Date mean in BP in years before 1950 CE (OxCal mu for a direct radiocarbon date)` = 5000,
  `Date standard deviation in BP` = 40, GISLat = 45, GISLon = 10,
  `Political Entity` = "Synthia", `SNPs hit on autosomal targets` = 39000,
  `Library type (minus=no.damage.correction, half=damage.retained)` = vapply(inds$pop, function(g) lib[[g]][1], ""),
  `Data source` = paste("1240K", vapply(inds$pop, function(g) lib[[g]][2], "")),
  Publication = "Synthetic 2026", `Molecular Sex` = "U", ASSESSMENT = "PASS",
  check.names = FALSE
)
write.table(anno, file.path(out, "syn.anno"), quote = FALSE, sep = "\t", row.names = FALSE)
cat("wrote", nsnp, "SNPs x", nrow(inds), "individuals to", out, "\n")
