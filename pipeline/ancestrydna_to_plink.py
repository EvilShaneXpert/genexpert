#!/usr/bin/env python3
"""
Step 1 of the consumer-DNA path: AncestryDNA raw .txt -> PLINK text (.map/.ped).

Parses an AncestryDNA raw download and writes a one-sample PLINK text fileset,
keeping only autosomal biallelic SNP calls. AncestryDNA reports alleles on the
forward strand of GRCh37, which is the same build as the AADR 1240K panel, so
positions line up directly.

What this deliberately does NOT do: resolve strand against a reference or drop
palindromic A/T and C/G sites. That needs the AADR allele definitions and so
belongs in step 2, at merge time. Deciding it here from a single sample would
be guesswork.

Stdlib only, so it runs before PLINK is installed. Run with -I.

  python -I ancestrydna_to_plink.py --in AncestryDNA.txt --out mysample --name ME
  python -I ancestrydna_to_plink.py --self-test

Step 2 installs PLINK; this prints the make-bed command for you to run next:
  plink --file mysample --make-bed --out mysample
"""
import argparse
import sys

ACGT = {"A", "C", "G", "T"}
MISSING_TOKENS = {"0", "00", "-", "--", ".", ""}
AUTOSOMES = {str(c) for c in range(1, 23)}


def _norm(a):
    """An allele PLINK accepts, or '0' for anything that is not a clean base."""
    return a if a in ACGT else "0"


def convert(lines, name="SAMPLE"):
    """AncestryDNA rows -> (snps, stats).

    snps is a list of (chrom, rsid, pos, a1, a2) in file order, which is the
    order .map and .ped must share; a1/a2 are '0' for a missing call.
    """
    snps = []
    seen = set()
    st = {"rows": 0, "dup": 0, "nonauto": 0, "badallele": 0, "badrow": 0, "missing": 0, "kept": 0}

    for raw in lines:
        s = raw.strip()
        if not s or s[0] == "#":
            continue
        f = s.split()
        if len(f) < 5:
            st["badrow"] += 1
            continue
        rsid, chrom, pos, a1, a2 = f[0], f[1], f[2], f[3].upper(), f[4].upper()
        if rsid == "rsid" and chrom == "chromosome":
            continue  # the column header row
        st["rows"] += 1

        if chrom not in AUTOSOMES:
            st["nonauto"] += 1
            continue
        try:
            ipos = int(pos)
        except ValueError:
            st["badrow"] += 1
            continue
        if rsid in seen:
            st["dup"] += 1
            continue

        # A call is either both alleles clean bases, or wholly missing. A single
        # unreadable allele (an indel I/D, an N) drops the whole SNP.
        if a1 in MISSING_TOKENS or a2 in MISSING_TOKENS:
            n1 = n2 = "0"
            st["missing"] += 1
        else:
            n1, n2 = _norm(a1), _norm(a2)
            if n1 == "0" or n2 == "0":
                st["badallele"] += 1
                continue

        seen.add(rsid)
        snps.append((chrom, rsid, ipos, n1, n2))
        st["kept"] += 1

    return snps, st


def write_plink(snps, out, name):
    with open(out + ".map", "w") as m:
        for chrom, rsid, pos, _, _ in snps:
            m.write(f"{chrom}\t{rsid}\t0\t{pos}\n")
    with open(out + ".ped", "w") as p:
        geno = " ".join(f"{a1} {a2}" for _, _, _, a1, a2 in snps)
        # FID IID PAT MAT SEX PHENO, then the genotypes.
        p.write(f"{name} {name} 0 0 0 -9 {geno}\n")


def self_test():
    sample = (
        "#AncestryDNA raw data download\n"
        "#A comment line\n"
        "rsid\tchromosome\tposition\tallele1\tallele2\n"
        "rs1\t1\t100\tA\tG\n"       # normal
        "rs2\t1\t200\t0\t0\n"        # no-call -> missing
        "rs3\t2\t300\tI\tD\n"        # indel -> dropped
        "rs4\t23\t400\tA\tA\n"       # chrX -> dropped (non-autosomal)
        "rs5\t2\t500\tC\tT\n"        # normal
        "rs1\t1\t100\tA\tG\n"        # duplicate rsid -> dropped
        "badline\n"                  # too few fields -> dropped
        "rs6\t22\t600\tG\tG\n"       # normal
    ).splitlines()

    snps, st = convert(sample, "T")
    ids = [r[1] for r in snps]
    assert ids == ["rs1", "rs2", "rs5", "rs6"], ids
    assert st["nonauto"] == 1, st
    assert st["badallele"] == 1, st
    assert st["dup"] == 1, st
    assert st["missing"] == 1, st
    assert st["badrow"] == 1, st
    rs2 = next(r for r in snps if r[1] == "rs2")
    assert rs2[3] == "0" and rs2[4] == "0", rs2  # missing encoded as 0 0

    # The .ped line must be 6 fixed fields + 2 alleles per SNP.
    import io
    buf_map, buf_ped = io.StringIO(), io.StringIO()
    for chrom, rsid, pos, _, _ in snps:
        buf_map.write(f"{chrom}\t{rsid}\t0\t{pos}\n")
    geno = " ".join(f"{a1} {a2}" for _, _, _, a1, a2 in snps)
    buf_ped.write(f"T T 0 0 0 -9 {geno}\n")
    assert len(buf_ped.getvalue().split()) == 6 + 2 * len(snps)
    assert len(buf_map.getvalue().splitlines()) == len(snps)

    print("self-test passed:", st)


def main():
    ap = argparse.ArgumentParser(description="AncestryDNA raw .txt -> PLINK text (.map/.ped)")
    ap.add_argument("--in", dest="inp", help="AncestryDNA raw download .txt")
    ap.add_argument("--out", help="output prefix (writes <out>.map and <out>.ped)")
    ap.add_argument("--name", default="SAMPLE", help="sample id for FID/IID (default SAMPLE)")
    ap.add_argument("--self-test", action="store_true", help="run the built-in check and exit")
    a = ap.parse_args()

    if a.self_test:
        self_test()
        return
    if not a.inp or not a.out:
        ap.error("--in and --out are required (or use --self-test)")

    with open(a.inp, encoding="utf-8", errors="replace") as fh:
        snps, st = convert(fh, a.name)

    if not snps:
        sys.exit("no usable autosomal SNPs found -- is this an AncestryDNA raw file?")
    write_plink(snps, a.out, a.name)

    print(f"kept {st['kept']:,} autosomal SNPs ({st['missing']:,} of them no-calls)")
    print(f"dropped: {st['nonauto']:,} non-autosomal, {st['badallele']:,} indel/other, "
          f"{st['dup']:,} duplicate id, {st['badrow']:,} malformed")
    print(f"wrote {a.out}.map and {a.out}.ped")
    print(f"\nnext: plink --file {a.out} --make-bed --out {a.out}")


if __name__ == "__main__":
    main()
