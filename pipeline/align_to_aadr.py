#!/usr/bin/env python3
"""
Step 2 of the consumer-DNA path: align the consumer SNPs to the AADR panel.

Reads the consumer .bim (from `plink --file mysample --make-bed`) and the AADR
reference .bim, and decides, per shared rsid, whether the consumer genotype is
on the same strand, needs flipping, or must be dropped. Writes two PLINK input
lists (.flip and .extract) and prints the exact merge commands.

Why strand is resolved against the AADR allele pair and never the sample alone:
a single consumer sample is usually homozygous at most sites, so its .bim often
records only one allele (the other as PLINK's '0'). The reference pair is what
tells us the real two alleles and therefore the strand.

Dropped on purpose:
  - palindromic sites (AADR alleles A/T or C/G): strand is unknowable
  - mismatches: consumer alleles fit neither strand of the AADR pair

Stdlib only. Run with -I.

  python -I align_to_aadr.py --sample mysample.bim --ref aadr_subset.bim --out align
  python -I align_to_aadr.py --self-test
"""
import argparse
import sys

COMP = {"A": "T", "T": "A", "C": "G", "G": "C"}


def alleles(a1, a2):
    """The .bim allele pair as a set, dropping PLINK's '0' monomorphic marker."""
    return {a for a in (a1, a2) if a in COMP}


def classify(cset, aset):
    """How the consumer call relates to the AADR alleles:
    'keep', 'flip', 'ambiguous' (palindromic), 'mismatch', or 'noallele'."""
    if not cset or not aset:
        return "noallele"
    # Palindromic AADR site (A/T or C/G): the two strands look identical, so a
    # flip cannot be told from a match. Unusable, drop.
    if aset in ({"A", "T"}, {"C", "G"}):
        return "ambiguous"
    same = cset <= aset
    flip = {COMP[b] for b in cset} <= aset
    if same and not flip:
        return "keep"
    if flip and not same:
        return "flip"
    # same and flip together only happens for palindromes (handled above); the
    # remaining case is neither, i.e. a different variant at this id.
    return "mismatch"


def read_bim(path):
    """rsid -> (a1, a2). A later duplicate overwrites; PLINK rejects dup ids
    upstream, so this only matters for a malformed hand-made file."""
    out = {}
    with open(path) as fh:
        for line in fh:
            p = line.split()
            if len(p) >= 6:
                out[p[1]] = (p[4].upper(), p[5].upper())
    return out


def align(sample_bim, ref_bim):
    keep, flip = [], []
    st = {"shared": 0, "keep": 0, "flip": 0, "ambiguous": 0, "mismatch": 0, "noallele": 0}
    for rsid, (c1, c2) in sample_bim.items():
        ref = ref_bim.get(rsid)
        if ref is None:
            continue  # not in the panel; nothing to merge it into
        st["shared"] += 1
        verdict = classify(alleles(c1, c2), alleles(*ref))
        st[verdict] += 1
        if verdict in ("keep", "flip"):
            keep.append(rsid)
            if verdict == "flip":
                flip.append(rsid)
    return keep, flip, st


def write_lists(keep, flip, out):
    with open(out + ".extract", "w") as f:
        f.write("".join(r + "\n" for r in keep))
    with open(out + ".flip", "w") as f:
        f.write("".join(r + "\n" for r in flip))


def self_test():
    # rsid -> (sample alleles, ref alleles, expected verdict)
    cases = {
        "rs_keep":     (("A", "G"), ("A", "G"), "keep"),
        "rs_flip":     (("A", "C"), ("T", "G"), "flip"),    # comp(A,C) = (T,G)
        "rs_pal":      (("A", "T"), ("A", "T"), "ambiguous"),
        "rs_mis":      (("A", "G"), ("A", "C"), "mismatch"),
        "rs_homo":     (("A", "0"), ("A", "G"), "keep"),    # monomorphic consumer
        "rs_homoflip": (("A", "0"), ("T", "C"), "flip"),    # A is comp of T
    }
    for k, (s, r, want) in cases.items():
        got = classify(alleles(*s), alleles(*r))
        assert got == want, (k, got, want)

    sample = {k: v[0] for k, v in cases.items()}
    sample["rs_only_sample"] = ("A", "G")  # absent from ref -> ignored
    ref = {k: v[1] for k, v in cases.items()}
    ref["rs_only_ref"] = ("A", "G")

    keep, flip, st = align(sample, ref)
    assert st["shared"] == 6, st
    assert set(keep) == {"rs_keep", "rs_flip", "rs_homo", "rs_homoflip"}, keep
    assert set(flip) == {"rs_flip", "rs_homoflip"}, flip
    print("self-test passed:", st)


def main():
    ap = argparse.ArgumentParser(description="Align consumer SNPs to the AADR panel")
    ap.add_argument("--sample", help="consumer .bim (from plink --make-bed)")
    ap.add_argument("--ref", help="AADR reference .bim")
    ap.add_argument("--out", default="align", help="output prefix (default 'align')")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()

    if a.self_test:
        self_test()
        return
    if not a.sample or not a.ref:
        ap.error("--sample and --ref are required (or use --self-test)")

    keep, flip, st = align(read_bim(a.sample), read_bim(a.ref))
    if not keep:
        sys.exit("no usable shared SNPs -- are --sample and --ref the same build (GRCh37)?")
    write_lists(keep, flip, a.out)

    print(f"shared with panel : {st['shared']:,}")
    print(f"  kept            : {st['keep'] + st['flip']:,} ({st['flip']:,} flipped)")
    print(f"  dropped         : {st['ambiguous']:,} palindromic, {st['mismatch']:,} mismatch")
    print(f"wrote {a.out}.extract ({len(keep):,} ids) and {a.out}.flip ({len(flip):,} ids)")
    print("\nnext (needs PLINK):")
    print(f"  plink --bfile mysample --flip {a.out}.flip --extract {a.out}.extract "
          f"--make-bed --out mysample_aligned")
    print(f"  plink --bfile aadr_subset --extract {a.out}.extract --make-bed --out aadr_shared")
    print(f"  plink --bfile mysample_aligned --bmerge aadr_shared --make-bed --out merged")


if __name__ == "__main__":
    main()
